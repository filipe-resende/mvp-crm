using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Abstractions.Services;
using CrmApp.Application.Common;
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
/// concluídos com o resumo do ciclo dela. A falha de uma equipe não impede as demais.
/// </summary>
public sealed record SyncMetaAdsSheetCommand : ICommand<MetaAdsSyncOutcome>;

internal sealed class SyncMetaAdsSheetCommandHandler(
    IUnitOfWork unitOfWork,
    IReadDbContext db,
    IGoogleSheetsReader sheets,
    TimeProvider clock) : ICommandHandler<SyncMetaAdsSheetCommand, MetaAdsSyncOutcome>
{
    private const string Provider = "google_sheets_service_account";
    private const string NewLeadTemperature = "quente";
    private const string NewLeadAwareness = "NC1";

    public async Task<MetaAdsSyncOutcome> Handle(SyncMetaAdsSheetCommand command, CancellationToken cancellationToken)
    {
        var settings = await unitOfWork.GetRequiredAsync<MetaAdsSettings>(MetaAdsSettings.SingletonId, cancellationToken);
        var interval = Math.Max(1, settings.SyncIntervalMinutes);
        var now = clock.GetLocalNow().ToOffset(Appointment.BusinessOffset);
        var teamSheets = await unitOfWork.Repository<TeamSheet>().ListAsync(_ => true, cancellationToken);
        var pending = await unitOfWork.Repository<LeadImport>().ListAsync(
            i => i.Source == "meta-ads" && (i.Status == "pendente" || i.Status == "processando"), cancellationToken);

        // Pedidos de equipes sem planilha: não há o que ler.
        var configuredTeams = teamSheets.Where(t => t.SheetId is not null).Select(t => t.Id).ToHashSet();
        foreach (var request in pending.Where(r => r.ManagerId is null || !configuredTeams.Contains(r.ManagerId)))
            request.Fail();
        foreach (var sheet in teamSheets.Where(t => t.SheetId is null && pending.Any(r => r.ManagerId == t.Id)))
            sheet.RecordSync(new MetaAdsSyncResult(now, "Manual", Provider, 0, 0, 1,
                "Planilha não configurada: informe o link da planilha da equipe."));

        if (sheets.CredentialEmail is null)
        {
            const string noKey = "A chave da service account não está instalada no servidor.";
            var requested = pending.Where(r => r.ManagerId is not null && configuredTeams.Contains(r.ManagerId)).ToList();
            foreach (var request in requested) request.Fail();
            foreach (var sheet in teamSheets.Where(t => requested.Any(r => r.ManagerId == t.Id)))
                sheet.RecordSync(new MetaAdsSyncResult(now, "Manual", Provider, 0, 0, 1, noKey));
            if (pending.Count > 0) await unitOfWork.SaveChangesAsync(cancellationToken);
            return new MetaAdsSyncOutcome(false, 0, 0, 0, noKey, interval);
        }

        var context = new SyncContext(
            await KnownContacts.LoadAsync(db, cancellationToken),
            (await db.Query<IncomeRange>().Select(r => r.Id).ToListAsync(cancellationToken)).ToHashSet(),
            (await db.Query<SourcePage>().Select(p => p.Id).ToListAsync(cancellationToken)).ToHashSet(),
            settings.CampaignRegions
                .GroupBy(r => r.Code.Trim(), StringComparer.OrdinalIgnoreCase)
                .ToDictionary(g => g.Key, g => g.First().Region, StringComparer.OrdinalIgnoreCase),
            now);

        int created = 0, duplicated = 0, invalid = 0;
        var messages = new List<string>();
        foreach (var sheet in teamSheets.Where(t => t.SheetId is not null))
        {
            var requests = pending.Where(r => r.ManagerId == sheet.Id).ToList();
            var mode = requests.Count > 0 ? "Manual" : $"Automática ({interval} min)";
            var result = await SyncTeamAsync(sheet, context, cancellationToken);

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
            if (result.Message is not null) messages.Add($"equipe {sheet.Id}: {result.Message}");
        }

        if (created > 0)
        {
            (await unitOfWork.GetRequiredAsync<Stage>(Catalogs.PoolStageId, cancellationToken)).Add(created);
            (await unitOfWork.GetRequiredAsync<Origin>(Catalogs.MetaAdsOriginId, cancellationToken)).AddLeads(created);
        }

        await unitOfWork.SaveChangesAsync(cancellationToken);
        return new MetaAdsSyncOutcome(teamSheets.Count > 0, created, duplicated, invalid,
            messages.Count > 0 ? string.Join(" | ", messages) : null, interval);
    }

    private sealed record SyncContext(KnownContacts Known, HashSet<string> IncomeRangeIds, HashSet<string> SourcePageIds,
        Dictionary<string, string> RegionByCode, DateTimeOffset Now);

    private sealed record TeamResult(bool Failed, int Created, int Duplicated, int Invalid, int MissingTabs, string? Message);

    private async Task<TeamResult> SyncTeamAsync(TeamSheet sheet, SyncContext context, CancellationToken cancellationToken)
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

        int created = 0, duplicated = 0, invalid = 0;
        var warnings = missingTabs.Select(t => $"aba \"{t}\" não existe na planilha").ToList();
        foreach (var (tab, rows) in rowsByTab)
        {
            if (rows.Count == 0) continue;
            var reader = new MetaAdsSheetReader(rows[0]);
            if (!reader.HasRequiredColumns)
            {
                warnings.Add($"aba \"{tab}\" sem as colunas de nome e telefone/e-mail");
                invalid += rows.Skip(1).Count(r => !MetaAdsSheetReader.IsBlank(r));
                continue;
            }

            for (var i = 1; i < rows.Count; i++)
            {
                if (MetaAdsSheetReader.IsBlank(rows[i])) continue;
                var row = reader.Read(rows[i], i + 1);
                if (row.Name is null || (row.PhoneDigits is null && row.Email is null))
                {
                    invalid++;
                    continue;
                }
                if (context.Known.IsDuplicate(sheet.Id, row))
                {
                    duplicated++;
                    continue;
                }

                var lead = BuildLead(row, tab, context.Now, context.RegionByCode, context.IncomeRangeIds, context.SourcePageIds);
                lead.AssignTeam(sheet.Id);
                unitOfWork.Repository<Lead>().Add(lead);
                context.Known.Add(sheet.Id, row);
                created++;
            }
        }

        var message = warnings.Count > 0 ? $"Atenção: {string.Join("; ", warnings)}." : null;
        return new TeamResult(false, created, duplicated, invalid, missingTabs.Count, message);
    }

    private Lead BuildLead(MetaAdsSheetRow row, string tab, DateTimeOffset now, Dictionary<string, string> regionByCode,
        HashSet<string> incomeRangeIds, HashSet<string> sourcePageIds)
    {
        var campaign = row.CampaignName?.Trim();
        // A coluna H pode trazer só o código bruto do Meta (c:5264...): a tabela de conversão das Configurações dá a região.
        string? region = campaign is null
            ? null
            : campaign.StartsWith("c:", StringComparison.OrdinalIgnoreCase)
                ? regionByCode.GetValueOrDefault(campaign)
                : campaign;
        var incomeRangeId = MetaAdsAnswers.IncomeRangeId(row.Income);
        var sourcePageId = row.CampaignId is { } id && sourcePageIds.Contains($"meta-sheets-c-{id}") ? $"meta-sheets-c-{id}" : null;

        var notes = new List<string> { $"Importado da planilha Meta Ads (aba {tab}, linha {row.RowNumber})." };
        if (campaign is not null) notes.Add($"Campanha: {campaign}.");
        if (row.Objective is not null) notes.Add($"Objetivo: {row.Objective}.");
        if (row.Income is not null) notes.Add($"Renda informada: {row.Income}.");

        var data = new LeadData(
            StageId: Catalogs.PoolStageId,
            Name: Truncate(row.Name, 200)!,
            Temperature: NewLeadTemperature,
            Awareness: NewLeadAwareness,
            TypologyId: null,
            PrimaryPhone: row.PhoneDigits is null ? "Sem telefone" : MetaAdsSheetReader.FormatPhone(row.PhoneDigits),
            SecondaryPhone: null,
            IncomeRangeId: incomeRangeId is not null && incomeRangeIds.Contains(incomeRangeId) ? incomeRangeId : null,
            OriginId: Catalogs.MetaAdsOriginId,
            SourcePageId: sourcePageId,
            ReferredBy: null,
            BrokerId: null,
            Email: row.Email,
            Region: Truncate(region, 200),
            Purpose: MetaAdsAnswers.Purpose(row.Objective),
            BudgetRange: null,
            DownPayment: null,
            Timeframe: null,
            PaymentMethod: null,
            Notes: Truncate(string.Join(" ", notes), Lead.MaxNotesLength));

        // Data real do cadastro no formulário; sem ela (ou no futuro), a hora da importação.
        var createdAt = row.CreatedTime is { } at && at <= now ? at.ToOffset(Appointment.BusinessOffset) : now;
        var lead = new Lead(Entity.NewId(), data, createdAt);
        if (row.ExternalId is not null) lead.LinkExternalId(Truncate(row.ExternalId, 100)!);
        return lead;
    }

    private static string? Truncate(string? value, int max = 500) =>
        value is null || value.Length <= max ? value : value[..max];

    /// <summary>
    /// Contatos já existentes para a checagem de duplicidade: ids do Meta em todo o sistema (o índice é único) e
    /// telefones (só dígitos) e e-mails por equipe.
    /// </summary>
    private sealed class KnownContacts
    {
        private readonly HashSet<string> _externalIds = new(StringComparer.OrdinalIgnoreCase);
        private readonly HashSet<string> _phones = [];
        private readonly HashSet<string> _emails = new(StringComparer.OrdinalIgnoreCase);

        public static async Task<KnownContacts> LoadAsync(IReadDbContext db, CancellationToken cancellationToken)
        {
            var known = new KnownContacts();
            var leads = await db.Query<Lead>()
                .Select(l => new { l.ManagerId, l.ExternalId, l.PrimaryPhone, l.SecondaryPhone, l.Email })
                .ToListAsync(cancellationToken);
            foreach (var lead in leads)
            {
                if (lead.ExternalId is not null) known._externalIds.Add(lead.ExternalId);
                foreach (var phone in new[] { lead.PrimaryPhone, lead.SecondaryPhone })
                    if (MetaAdsSheetReader.ToPhoneDigits(phone) is { } digits) known._phones.Add(Key(lead.ManagerId, digits));
                if (!string.IsNullOrWhiteSpace(lead.Email)) known._emails.Add(Key(lead.ManagerId, lead.Email.Trim()));
            }
            return known;
        }

        public bool IsDuplicate(string team, MetaAdsSheetRow row) =>
            (row.ExternalId is not null && _externalIds.Contains(row.ExternalId)) ||
            (row.PhoneDigits is not null && _phones.Contains(Key(team, row.PhoneDigits))) ||
            (row.Email is not null && _emails.Contains(Key(team, row.Email)));

        public void Add(string team, MetaAdsSheetRow row)
        {
            if (row.ExternalId is not null) _externalIds.Add(row.ExternalId);
            if (row.PhoneDigits is not null) _phones.Add(Key(team, row.PhoneDigits));
            if (row.Email is not null) _emails.Add(Key(team, row.Email));
        }

        private static string Key(string? team, string value) => $"{team}|{value}";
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
