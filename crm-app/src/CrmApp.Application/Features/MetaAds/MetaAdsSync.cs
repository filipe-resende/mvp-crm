using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Abstractions.Services;
using CrmApp.Application.Common;
using CrmApp.Application.Features.LeadImports;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.MetaAds;

/// <summary>Resultado de um ciclo de sincronização (usado pelo serviço em segundo plano para log e intervalo).</summary>
public sealed record MetaAdsSyncOutcome(bool Ran, int Created, int Duplicated, int Invalid, string? Message,
    int IntervalMinutes);

/// <summary>
/// Lê a planilha de cada equipe (todas as abas de leads, com ou sem cabeçalho, seja qual for o nome) e cria os leads novos em
/// Encaminhar, na equipe dona da planilha (origem Meta ADS). Duplicado = mesmo id do Meta (em qualquer equipe), ou mesmo
/// telefone ou e-mail de um lead da equipe; duplicado nunca altera o lead existente. Pedidos manuais pendentes
/// ("Sincronizar Planilha Agora") de cada equipe são concluídos com o resumo do ciclo dela e o registro passo a passo
/// (<see cref="LeadImport.Log"/>, o console da tela); pedidos sem equipe (conta agregadora: regional, diretor,
/// superadmin) leem todas as planilhas e são concluídos com o total e o registro de todas. As planilhas do regional
/// (sem equipe) entram como um grupo à parte: os leads delas ficam sem equipe. A falha de uma equipe não impede as demais.
/// </summary>
public sealed record SyncMetaAdsSheetCommand : ICommand<MetaAdsSyncOutcome>;

internal sealed class SyncMetaAdsSheetCommandHandler(
    IUnitOfWork unitOfWork,
    IReadDbContext db,
    IGoogleSheetsReader sheets,
    TimeProvider clock) : ICommandHandler<SyncMetaAdsSheetCommand, MetaAdsSyncOutcome>
{
    private const string Provider = "google_sheets_service_account";
    private const string NoSheet = "Planilha não configurada: informe o link da planilha da equipe.";
    private const string NoKey = "A chave da service account não está instalada no servidor.";
    /// <summary>Chave do grupo das planilhas do regional (sem equipe) na leitura por equipe.</summary>
    private const string RegionalGroup = "";

    public async Task<MetaAdsSyncOutcome> Handle(SyncMetaAdsSheetCommand command, CancellationToken cancellationToken)
    {
        var settings = await unitOfWork.GetRequiredAsync<MetaAdsSettings>(MetaAdsSettings.SingletonId, cancellationToken);
        var interval = Math.Max(1, settings.SyncIntervalMinutes);
        var now = clock.GetLocalNow().ToOffset(Appointment.BusinessOffset);
        var teamSheets = (await unitOfWork.Repository<TeamSheet>().ListAsync(_ => true, cancellationToken))
            .ToDictionary(t => t.Id, StringComparer.Ordinal);
        var sheetsByTeam = (await unitOfWork.Repository<LeadSheet>().ListAsync(_ => true, cancellationToken))
            .OrderBy(s => s.AddedAt)
            .GroupBy(s => s.ManagerId ?? RegionalGroup, StringComparer.Ordinal)
            .ToDictionary(g => g.Key, g => g.ToList(), StringComparer.Ordinal);
        var pending = await unitOfWork.Repository<LeadImport>().ListAsync(
            i => i.Source == "meta-ads" && (i.Status == "pendente" || i.Status == "processando"), cancellationToken);

        // A tela acompanha o pedido: "processando" assim que o serviço o pega, antes de ler o Google.
        if (pending.Any(r => r.Status == "pendente"))
        {
            foreach (var request in pending) request.StartProcessing();
            await unitOfWork.SaveChangesAsync(cancellationToken);
        }

        // Pedidos de equipes sem planilha: não há o que ler. Pedido de todas as equipes sem nenhuma planilha, idem.
        var configuredTeams = sheetsByTeam.Keys.ToHashSet(StringComparer.Ordinal);
        var allTeamsRequests = pending.Where(r => r.ManagerId is null).ToList();
        foreach (var request in pending.Where(r => r.ManagerId is not null && !configuredTeams.Contains(r.ManagerId)))
        {
            FailWith(request, NoSheet);
            teamSheets.GetValueOrDefault(request.ManagerId!)?.RecordSync(
                new MetaAdsSyncResult(now, "Manual", Provider, 0, 0, 1, NoSheet));
        }
        if (configuredTeams.Count == 0)
            foreach (var request in allTeamsRequests) FailWith(request, "Nenhuma equipe tem planilha configurada.");

        if (sheets.CredentialEmail is null)
        {
            var requested = pending.Where(r => r.ManagerId is not null && configuredTeams.Contains(r.ManagerId)).ToList();
            foreach (var request in requested.Concat(allTeamsRequests)) FailWith(request, NoKey);
            foreach (var request in requested)
                teamSheets.GetValueOrDefault(request.ManagerId!)?.RecordSync(
                    new MetaAdsSyncResult(now, "Manual", Provider, 0, 0, 1, NoKey));
            if (pending.Count > 0) await unitOfWork.SaveChangesAsync(cancellationToken);
            return new MetaAdsSyncOutcome(false, 0, 0, 0, NoKey, interval);
        }

        var session = await LeadImportSession.StartAsync(unitOfWork, db, now, cancellationToken);
        var teamNames = await db.Query<Account>()
            .Where(a => configuredTeams.Contains(a.Id))
            .ToDictionaryAsync(a => a.Id, a => a.Name, cancellationToken);

        int created = 0, duplicated = 0, invalid = 0, failedTeams = 0;
        var messages = new List<string>();
        var allTeamsLog = new List<ImportLogEntry>();
        foreach (var (team, teamLeadSheets) in sheetsByTeam)
        {
            var teamSheet = teamSheets.GetValueOrDefault(team);
            var requests = team == RegionalGroup ? [] : pending.Where(r => r.ManagerId == team).ToList();
            var mode = requests.Count > 0 || allTeamsRequests.Count > 0 ? "Manual" : $"Automática ({interval} min)";

            // Cada planilha da equipe é lida e registrada; a equipe leva a soma (falha só se nenhuma pôde ser lida).
            var results = new List<SheetResult>();
            foreach (var leadSheet in teamLeadSheets)
            {
                var sheetResult = await SyncSheetAsync(leadSheet, teamSheet, session, cancellationToken);
                leadSheet.RecordSync(new MetaAdsSyncResult(now, mode, Provider, sheetResult.Created, sheetResult.Duplicated,
                    sheetResult.Invalid + sheetResult.Errors, Truncate(sheetResult.Message)));
                results.Add(sheetResult);
            }
            var result = SheetResult.Sum(results);
            teamSheet?.RecordSync(new MetaAdsSyncResult(now, mode, Provider, result.Created, result.Duplicated,
                result.Invalid + result.Errors, Truncate(result.Message)));

            foreach (var request in requests)
            {
                request.WriteLog(result.Log);
                if (result.Failed) request.Fail();
                else request.Complete(new LeadImportSummary(result.Created, result.Duplicated, result.Invalid));
            }
            if (allTeamsRequests.Count > 0)
            {
                allTeamsLog.Add(SyncLog.Info(team == RegionalGroup
                    ? "— Planilhas do regional (leads sem equipe) —"
                    : $"— Equipe {teamNames.GetValueOrDefault(team, team)} —"));
                allTeamsLog.AddRange(result.Log);
            }

            created += result.Created;
            duplicated += result.Duplicated;
            invalid += result.Invalid;
            if (result.Failed) failedTeams++;
            if (result.Message is not null) messages.Add($"{(team == RegionalGroup ? "regional" : $"equipe {team}")}: {result.Message}");
        }

        // Pedido de todas as equipes: falha só se nenhuma equipe pôde ser lida; senão leva o total do ciclo.
        if (configuredTeams.Count > 0)
            foreach (var request in allTeamsRequests)
            {
                var failed = failedTeams == configuredTeams.Count;
                request.WriteLog(allTeamsLog.Append(failed
                    ? SyncLog.Error("Nenhuma planilha pôde ser lida.")
                    : SyncLog.Totals("Todas as equipes", created, duplicated, invalid)));
                if (failed) request.Fail();
                else request.Complete(new LeadImportSummary(created, duplicated, invalid));
            }

        await session.UpdateCountersAsync(cancellationToken);

        await unitOfWork.SaveChangesAsync(cancellationToken);
        return new MetaAdsSyncOutcome(configuredTeams.Count > 0 || pending.Count > 0, created, duplicated, invalid,
            messages.Count > 0 ? string.Join(" | ", messages) : null, interval);
    }

    private static void FailWith(LeadImport request, string message)
    {
        request.WriteLog([SyncLog.Error(message)]);
        request.Fail();
    }

    private sealed record SheetResult(bool Failed, int Created, int Duplicated, int Invalid, int Errors, string? Message,
        IReadOnlyList<ImportLogEntry> Log)
    {
        /// <summary>Soma das planilhas da equipe: falha só se todas falharam; o registro junta o de cada uma.</summary>
        public static SheetResult Sum(IReadOnlyList<SheetResult> results)
        {
            if (results.Count == 1) return results[0];
            var messages = results.Where(r => r.Message is not null).Select(r => r.Message!).ToList();
            var log = results.SelectMany(r => r.Log).ToList();
            int created = results.Sum(r => r.Created), duplicated = results.Sum(r => r.Duplicated), invalid = results.Sum(r => r.Invalid);
            log.Add(SyncLog.Totals($"Total das {results.Count} planilhas da equipe", created, duplicated, invalid));
            return new SheetResult(results.All(r => r.Failed), created, duplicated, invalid, results.Sum(r => r.Errors),
                messages.Count > 0 ? string.Join(" | ", messages) : null, log);
        }
    }

    /// <summary>Linhas com erro detalhadas por aba no registro; as demais entram só na contagem.</summary>
    private const int MaxRowErrorsPerTab = 20;

    /// <summary>
    /// Lê todas as abas da planilha (menos as inativas na configuração) e importa as de leads, com a mesma leitura do
    /// arquivo enviado (<see cref="SpreadsheetLeadRows"/>): com ou sem cabeçalho, e o nome da aba não importa. As outras
    /// (resumo, painel, vagas de emprego) são puladas sem erro; só avisa se nenhuma aba tiver leads. Cada passo vai para o registro (console da tela).
    /// </summary>
    private async Task<SheetResult> SyncSheetAsync(LeadSheet sheet, TeamSheet? teamSheet, LeadImportSession session,
        CancellationToken cancellationToken)
    {
        var log = new List<ImportLogEntry>();
        IReadOnlyDictionary<string, IReadOnlyList<IReadOnlyList<string>>> rowsByTab;
        IReadOnlyList<string> allTabs;
        try
        {
            var spreadsheet = await sheets.GetSpreadsheetAsync(sheet.Id, cancellationToken);
            allTabs = spreadsheet.Tabs;
            sheet.RecordTitle(spreadsheet.Title);
            log.Add(SyncLog.Info($"Planilha \"{spreadsheet.Title}\" aberta: {allTabs.Count} aba(s) ({string.Join(", ", allTabs)})."));
            var tabs = new List<string>();
            foreach (var tab in allTabs)
            {
                if (teamSheet?.IsIgnoredTab(tab) == true) log.Add(SyncLog.Info($"Aba \"{tab}\" ignorada: marcada como inativa nas Configurações."));
                else tabs.Add(tab);
            }
            rowsByTab = tabs.Count == 0
                ? new Dictionary<string, IReadOnlyList<IReadOnlyList<string>>>()
                : await sheets.GetRowsAsync(sheet.Id, tabs, cancellationToken);
        }
        catch (GoogleSheetsException ex)
        {
            var error = MetaAdsMessages.ForGoogleError(ex, sheets.CredentialEmail);
            log.Add(SyncLog.Error(sheet.Title is null ? error : $"Planilha \"{sheet.Title}\": {error}"));
            return new SheetResult(true, 0, 0, 0, 1, error, log);
        }

        var deleted = await DeletedSheetLeads.LoadAsync(db, sheet.Id, cancellationToken);
        int createdBefore = session.Created, duplicatedBefore = session.Duplicated, invalidBefore = session.Invalid;
        var leadTabs = 0;
        foreach (var (tab, rows) in rowsByTab)
        {
            if (rows.Count == 0)
            {
                log.Add(SyncLog.Info($"Aba \"{tab}\" pulada: está vazia."));
                continue;
            }
            var reading = SpreadsheetLeadRows.Read([new SpreadsheetTab(tab, rows)]).Single();
            if (reading.SkippedReason is not null)
            {
                log.Add(SyncLog.Warning($"Aba \"{tab}\" pulada: {reading.SkippedReason}."));
                continue;
            }
            if (!reading.IsLeadTab)
            {
                log.Add(SyncLog.Info($"Aba \"{tab}\" pulada: não encontrei as colunas de nome e telefone/e-mail na primeira " +
                                     $"linha nem leads nas outras (primeira linha: {SyncLog.Columns(reading.FirstRow)})."));
                continue;
            }
            leadTabs++;

            log.Add(SyncLog.Info($"Aba \"{tab}\": {reading.Rows.Count} linha(s) com dados."));
            if (reading.Header == TabHeader.None)
                log.Add(SyncLog.Warning($"Aba \"{tab}\": sem cabeçalho; nome e contato identificados pelo conteúdo das células."));
            else if (reading.MissingColumns.Count > 0)
                log.Add(SyncLog.Warning($"Aba \"{tab}\": colunas não encontradas: {string.Join(", ", reading.MissingColumns)} " +
                                        (reading.Header == TabHeader.Partial
                                            ? "(procuradas no conteúdo das células)."
                                            : "(esses campos ficam em branco nos leads).")));

            int tabCreated = 0, tabDuplicated = 0, tabInvalid = 0, tabDeleted = 0;
            foreach (var row in reading.Rows)
            {
                if (deleted.Contains(row))
                {
                    tabDeleted++;
                    continue;
                }
                switch (session.Add(row, $"Importado da planilha Meta Ads (aba {tab}, linha {row.RowNumber}).",
                            ImportedLeadDefaults.MetaAds, sheet.ManagerId, sheet.Id))
                {
                    case ImportRowOutcome.Created: tabCreated++; break;
                    case ImportRowOutcome.Duplicated: tabDuplicated++; break;
                    default:
                        if (++tabInvalid <= MaxRowErrorsPerTab)
                            log.Add(SyncLog.Warning($"Aba \"{tab}\", linha {row.RowNumber}: " +
                                                    (row.Name is null ? "sem nome." : "sem telefone válido e sem e-mail válido.")));
                        break;
                }
            }
            if (tabInvalid > MaxRowErrorsPerTab)
                log.Add(SyncLog.Warning($"Aba \"{tab}\": mais {tabInvalid - MaxRowErrorsPerTab} linha(s) com erro."));
            if (tabDeleted > 0)
                log.Add(SyncLog.Info($"Aba \"{tab}\": {tabDeleted} linha(s) de leads excluídos no Armazenamento, não importadas de novo."));
            log.Add(SyncLog.Totals($"Aba \"{tab}\"", tabCreated, tabDuplicated, tabInvalid));
        }

        string? message = null;
        if (leadTabs == 0)
        {
            message = $"Atenção: nenhuma aba tem as colunas de nome e telefone/e-mail, nem leads sem cabeçalho (abas: {string.Join(", ", allTabs)}).";
            log.Add(SyncLog.Error(message));
        }
        var created = session.Created - createdBefore;
        var duplicated = session.Duplicated - duplicatedBefore;
        var invalid = session.Invalid - invalidBefore;
        if (leadTabs > 1) log.Add(SyncLog.Totals("Total da planilha", created, duplicated, invalid));
        return new SheetResult(false, created, duplicated, invalid, leadTabs > 0 ? 0 : 1, message, log);
    }

    private static string? Truncate(string? value, int max = 500) =>
        value is null || value.Length <= max ? value : value[..max];
}

/// <summary>
/// Leads da planilha apagados pelo botão "Excluir leads": as linhas deles continuam na planilha e não são importadas de
/// novo. Mesmo id do Meta nunca volta; mesmo telefone ou e-mail só volta num cadastro feito depois da exclusão
/// (<c>created_time</c>), que é um lead novo.
/// </summary>
internal sealed class DeletedSheetLeads
{
    private readonly HashSet<string> _externalIds = new(StringComparer.OrdinalIgnoreCase);
    /// <summary>Telefone ou e-mail → quando foi excluído pela última vez.</summary>
    private readonly Dictionary<string, DateTimeOffset> _contacts = new(StringComparer.OrdinalIgnoreCase);

    public static async Task<DeletedSheetLeads> LoadAsync(IReadDbContext db, string sheetId, CancellationToken cancellationToken)
    {
        var result = new DeletedSheetLeads();
        var list = await db.Query<DeletedSheetLead>().Where(d => d.SheetId == sheetId).ToListAsync(cancellationToken);
        foreach (var lead in list)
        {
            if (lead.ExternalId is not null) result._externalIds.Add(lead.ExternalId);
            foreach (var contact in new[] { lead.PhoneDigits, lead.Email })
                if (contact is not null && (!result._contacts.TryGetValue(contact, out var at) || at < lead.DeletedAt))
                    result._contacts[contact] = lead.DeletedAt;
        }
        return result;
    }

    public bool Contains(MetaAdsSheetRow row) =>
        (row.ExternalId is not null && _externalIds.Contains(row.ExternalId)) ||
        IsDeletedContact(row.PhoneDigits, row.CreatedTime) || IsDeletedContact(row.Email, row.CreatedTime);

    private bool IsDeletedContact(string? contact, DateTimeOffset? createdTime) =>
        contact is not null && _contacts.TryGetValue(contact, out var deletedAt) && !(createdTime > deletedAt);
}

/// <summary>Linhas do registro da sincronização (o console da tela).</summary>
internal static class SyncLog
{
    public static ImportLogEntry Info(string text) => new("info", text);
    public static ImportLogEntry Success(string text) => new("sucesso", text);
    public static ImportLogEntry Warning(string text) => new("aviso", text);
    public static ImportLogEntry Error(string text) => new("erro", text);

    /// <summary>"Aba X: 3 novo(s), 1 já existente(s), 0 com erro." (sucesso, ou aviso se houve erro).</summary>
    public static ImportLogEntry Totals(string label, int created, int duplicated, int invalid)
    {
        var text = $"{label}: {created} novo(s), {duplicated} já existente(s), {invalid} com erro.";
        return invalid > 0 ? Warning(text) : Success(text);
    }

    /// <summary>Até 10 nomes de coluna do cabeçalho, para o gerente ver o que a aba tem.</summary>
    public static string Columns(IReadOnlyList<string> header)
    {
        var names = header.Where(h => !string.IsNullOrWhiteSpace(h)).Select(h => h.Trim()).ToList();
        if (names.Count == 0) return "nenhuma";
        return names.Count <= 10 ? string.Join(", ", names) : $"{string.Join(", ", names.Take(10))} e mais {names.Count - 10}";
    }
}

/// <summary>Mensagens para o gerente a partir das falhas do Google (teste de conexão e sincronização).</summary>
internal static class MetaAdsMessages
{
    public static string ForGoogleError(GoogleSheetsException ex, string? serviceAccountEmail) => ex.StatusCode switch
    {
        401 => "O Google recusou a chave da service account. Gere uma nova chave e instale no servidor.",
        403 => $"Sem acesso: compartilhe a planilha com {serviceAccountEmail ?? "a service account do sistema"} (permissão de Leitor) " +
               "e confira se a Google Sheets API está ativada no projeto do Google Cloud.",
        404 => "Planilha não encontrada: confira o ID (trecho entre /d/ e /edit da URL).",
        429 => "O Google limitou as leituras (cota). A próxima tentativa é automática.",
        _ => ex.Message,
    };
}
