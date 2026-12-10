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
/// Lê a planilha de cada equipe (abas ativas) e cria os leads novos em Encaminhar, na equipe dona da planilha (origem
/// Meta ADS). Duplicado = mesmo id do Meta (em qualquer equipe), ou mesmo telefone ou e-mail de um lead da equipe;
/// duplicado nunca altera o lead existente. Pedidos manuais pendentes ("Sincronizar Planilha Agora") de cada equipe são
/// concluídos com o resumo do ciclo dela; pedidos sem equipe (conta agregadora: regional, diretor, superadmin) leem todas
/// as planilhas e são concluídos com o total. A falha de uma equipe não impede as demais.
/// </summary>
public sealed record SyncMetaAdsSheetCommand : ICommand<MetaAdsSyncOutcome>;

internal sealed class SyncMetaAdsSheetCommandHandler(
    IUnitOfWork unitOfWork,
    IReadDbContext db,
    IGoogleSheetsReader sheets,
    TimeProvider clock) : ICommandHandler<SyncMetaAdsSheetCommand, MetaAdsSyncOutcome>
{
    private const string Provider = "google_sheets_service_account";

    public async Task<MetaAdsSyncOutcome> Handle(SyncMetaAdsSheetCommand command, CancellationToken cancellationToken)
    {
        var settings = await unitOfWork.GetRequiredAsync<MetaAdsSettings>(MetaAdsSettings.SingletonId, cancellationToken);
        var interval = Math.Max(1, settings.SyncIntervalMinutes);
        var now = clock.GetLocalNow().ToOffset(Appointment.BusinessOffset);
        var teamSheets = await unitOfWork.Repository<TeamSheet>().ListAsync(_ => true, cancellationToken);
        var pending = await unitOfWork.Repository<LeadImport>().ListAsync(
            i => i.Source == "meta-ads" && (i.Status == "pendente" || i.Status == "processando"), cancellationToken);

        // Pedidos de equipes sem planilha: não há o que ler. Pedido de todas as equipes sem nenhuma planilha, idem.
        var configuredTeams = teamSheets.Where(t => t.SheetId is not null).Select(t => t.Id).ToHashSet();
        var allTeamsRequests = pending.Where(r => r.ManagerId is null).ToList();
        foreach (var request in pending.Where(r => r.ManagerId is not null && !configuredTeams.Contains(r.ManagerId)))
            request.Fail();
        if (configuredTeams.Count == 0)
            foreach (var request in allTeamsRequests) request.Fail();
        foreach (var sheet in teamSheets.Where(t => t.SheetId is null && pending.Any(r => r.ManagerId == t.Id)))
            sheet.RecordSync(new MetaAdsSyncResult(now, "Manual", Provider, 0, 0, 1,
                "Planilha não configurada: informe o link da planilha da equipe."));

        if (sheets.CredentialEmail is null)
        {
            const string noKey = "A chave da service account não está instalada no servidor.";
            var requested = pending.Where(r => r.ManagerId is not null && configuredTeams.Contains(r.ManagerId)).ToList();
            foreach (var request in requested.Concat(allTeamsRequests)) request.Fail();
            foreach (var sheet in teamSheets.Where(t => requested.Any(r => r.ManagerId == t.Id)))
                sheet.RecordSync(new MetaAdsSyncResult(now, "Manual", Provider, 0, 0, 1, noKey));
            if (pending.Count > 0) await unitOfWork.SaveChangesAsync(cancellationToken);
            return new MetaAdsSyncOutcome(false, 0, 0, 0, noKey, interval);
        }

        var session = await LeadImportSession.StartAsync(unitOfWork, db, now, cancellationToken);

        int created = 0, duplicated = 0, invalid = 0, failedTeams = 0;
        var messages = new List<string>();
        foreach (var sheet in teamSheets.Where(t => t.SheetId is not null))
        {
            var requests = pending.Where(r => r.ManagerId == sheet.Id).ToList();
            var mode = requests.Count > 0 || allTeamsRequests.Count > 0 ? "Manual" : $"Automática ({interval} min)";
            var result = await SyncTeamAsync(sheet, session, cancellationToken);

            sheet.RecordSync(new MetaAdsSyncResult(now, mode, Provider, result.Created, result.Duplicated,
                result.Invalid + result.MissingTabs, Truncate(result.Message)));
            foreach (var request in requests)
            {
                if (result.Failed) request.Fail();
                else request.Complete(new LeadImportSummary(result.Created, result.Duplicated, result.Invalid));
            }

            created += result.Created;
            duplicated += result.Duplicated;
            invalid += result.Invalid;
            if (result.Failed) failedTeams++;
            if (result.Message is not null) messages.Add($"equipe {sheet.Id}: {result.Message}");
        }

        // Pedido de todas as equipes: falha só se nenhuma planilha pôde ser lida; senão leva o total do ciclo.
        if (configuredTeams.Count > 0)
            foreach (var request in allTeamsRequests)
            {
                if (failedTeams == configuredTeams.Count) request.Fail();
                else request.Complete(new LeadImportSummary(created, duplicated, invalid));
            }

        await session.UpdateCountersAsync(cancellationToken);

        await unitOfWork.SaveChangesAsync(cancellationToken);
        return new MetaAdsSyncOutcome(teamSheets.Count > 0, created, duplicated, invalid,
            messages.Count > 0 ? string.Join(" | ", messages) : null, interval);
    }

    private sealed record TeamResult(bool Failed, int Created, int Duplicated, int Invalid, int MissingTabs, string? Message);

    private async Task<TeamResult> SyncTeamAsync(TeamSheet sheet, LeadImportSession session, CancellationToken cancellationToken)
    {
        var tabs = sheet.ActiveTabs;
        IReadOnlyDictionary<string, IReadOnlyList<IReadOnlyList<string>>> rowsByTab;
        List<string> missingTabs;
        try
        {
            var spreadsheet = await sheets.GetSpreadsheetAsync(sheet.SheetId!, cancellationToken);
            missingTabs = tabs.Where(t => !spreadsheet.Tabs.Contains(t, StringComparer.Ordinal)).ToList();
            rowsByTab = await sheets.GetRowsAsync(sheet.SheetId!, tabs.Except(missingTabs).ToList(), cancellationToken);
        }
        catch (GoogleSheetsException ex)
        {
            return new TeamResult(true, 0, 0, 0, 1, MetaAdsMessages.ForGoogleError(ex, sheets.CredentialEmail));
        }

        int createdBefore = session.Created, duplicatedBefore = session.Duplicated, invalidBefore = session.Invalid;
        var warnings = missingTabs.Select(t => $"aba \"{t}\" não existe na planilha").ToList();
        foreach (var (tab, rows) in rowsByTab)
        {
            if (rows.Count == 0) continue;
            var reader = new MetaAdsSheetReader(rows[0]);
            if (!reader.HasRequiredColumns)
            {
                warnings.Add($"aba \"{tab}\" sem as colunas de nome e telefone/e-mail");
                session.CountInvalid(rows.Skip(1).Count(r => !MetaAdsSheetReader.IsBlank(r)));
                continue;
            }

            for (var i = 1; i < rows.Count; i++)
            {
                if (MetaAdsSheetReader.IsBlank(rows[i])) continue;
                var row = reader.Read(rows[i], i + 1);
                session.Add(row, $"Importado da planilha Meta Ads (aba {tab}, linha {row.RowNumber}).",
                    ImportedLeadDefaults.MetaAds, sheet.Id);
            }
        }

        var message = warnings.Count > 0 ? $"Atenção: {string.Join("; ", warnings)}." : null;
        return new TeamResult(false, session.Created - createdBefore, session.Duplicated - duplicatedBefore,
            session.Invalid - invalidBefore, missingTabs.Count, message);
    }

    private static string? Truncate(string? value, int max = 500) =>
        value is null || value.Length <= max ? value : value[..max];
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
