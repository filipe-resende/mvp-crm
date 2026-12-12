using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Application.Features.MetaAds;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.LeadImports;

/// <summary>Como os leads de uma importação entram no CRM (etapa, origem, temperatura, corretor).</summary>
internal sealed record ImportedLeadDefaults(string StageId, string OriginId, string Temperature, string Awareness,
    string? BrokerId)
{
    /// <summary>Meta Ads (sincronização e planilha enviada): Encaminhar, Meta ADS, Quente, NC1, sem corretor.</summary>
    public static ImportedLeadDefaults MetaAds { get; } =
        new(Catalogs.PoolStageId, Catalogs.MetaAdsOriginId, "quente", "NC1", null);
}

/// <summary>
/// Contatos já existentes para a checagem de duplicidade: ids do Meta em todo o sistema (o índice é único) e telefones
/// (só dígitos) e e-mails por equipe e no sistema todo (este para a conta agregadora, que importa sem equipe).
/// </summary>
internal sealed class KnownContacts
{
    private readonly HashSet<string> _externalIds = new(StringComparer.OrdinalIgnoreCase);
    private readonly HashSet<string> _phones = [];
    private readonly HashSet<string> _emails = new(StringComparer.OrdinalIgnoreCase);
    private readonly HashSet<string> _anyPhones = [];
    private readonly HashSet<string> _anyEmails = new(StringComparer.OrdinalIgnoreCase);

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
                if (MetaAdsSheetReader.ToPhoneDigits(phone) is { } digits) known.AddPhone(lead.ManagerId, digits);
            if (!string.IsNullOrWhiteSpace(lead.Email)) known.AddEmail(lead.ManagerId, lead.Email.Trim());
        }
        return known;
    }

    /// <summary>Duplicado na equipe; com <paramref name="team"/> nulo (conta agregadora), em qualquer equipe.</summary>
    public bool IsDuplicate(string? team, MetaAdsSheetRow row) =>
        (row.ExternalId is not null && _externalIds.Contains(row.ExternalId)) ||
        (row.PhoneDigits is not null && (team is null ? _anyPhones : _phones).Contains(Key(team, row.PhoneDigits))) ||
        (row.Email is not null && (team is null ? _anyEmails : _emails).Contains(Key(team, row.Email)));

    public void Add(string? team, MetaAdsSheetRow row)
    {
        if (row.ExternalId is not null) _externalIds.Add(row.ExternalId);
        if (row.PhoneDigits is not null) AddPhone(team, row.PhoneDigits);
        if (row.Email is not null) AddEmail(team, row.Email);
    }

    private void AddPhone(string? team, string digits)
    {
        _phones.Add(Key(team, digits));
        _anyPhones.Add(Key(null, digits));
    }

    private void AddEmail(string? team, string email)
    {
        _emails.Add(Key(team, email));
        _anyEmails.Add(Key(null, email));
    }

    private static string Key(string? team, string value) => $"{team}|{value}";
}

/// <summary>
/// Uma rodada de importação: carrega uma vez as tabelas de apoio e os contatos conhecidos, cria os leads válidos e não
/// duplicados e, no fim, atualiza os contadores das etapas e das origens. Quem chama salva o unit of work.
/// </summary>
internal enum ImportRowOutcome { Created, Duplicated, Invalid }

internal sealed class LeadImportSession
{
    private readonly IUnitOfWork _unitOfWork;
    private readonly KnownContacts _known;
    private readonly HashSet<string> _incomeRangeIds;
    private readonly HashSet<string> _sourcePageIds;
    private readonly Dictionary<string, string> _regionByCode;
    private readonly Dictionary<(string Stage, string Origin), int> _createdBy = [];

    private LeadImportSession(IUnitOfWork unitOfWork, KnownContacts known, HashSet<string> incomeRangeIds,
        HashSet<string> sourcePageIds, Dictionary<string, string> regionByCode, DateTimeOffset now)
    {
        _unitOfWork = unitOfWork;
        _known = known;
        _incomeRangeIds = incomeRangeIds;
        _sourcePageIds = sourcePageIds;
        _regionByCode = regionByCode;
        Now = now;
    }

    public DateTimeOffset Now { get; }
    public int Created { get; private set; }
    public int Duplicated { get; private set; }
    public int Invalid { get; private set; }

    public LeadImportSummary Summary => new(Created, Duplicated, Invalid);

    public static async Task<LeadImportSession> StartAsync(IUnitOfWork unitOfWork, IReadDbContext db, DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        var settings = await unitOfWork.GetRequiredAsync<MetaAdsSettings>(MetaAdsSettings.SingletonId, cancellationToken);
        return new LeadImportSession(
            unitOfWork,
            await KnownContacts.LoadAsync(db, cancellationToken),
            (await db.Query<IncomeRange>().Select(r => r.Id).ToListAsync(cancellationToken)).ToHashSet(),
            (await db.Query<SourcePage>().Select(p => p.Id).ToListAsync(cancellationToken)).ToHashSet(),
            settings.CampaignRegions
                .GroupBy(r => r.Code.Trim(), StringComparer.OrdinalIgnoreCase)
                .ToDictionary(g => g.Key, g => g.First().Region, StringComparer.OrdinalIgnoreCase),
            now);
    }

    /// <summary>
    /// Linha sem nome, ou sem telefone e sem e-mail válidos, é inválida; contato já conhecido é duplicado. Devolve o que
    /// aconteceu com a linha (o registro da sincronização explica as inválidas).
    /// </summary>
    public ImportRowOutcome Add(MetaAdsSheetRow row, string sourceNote, ImportedLeadDefaults defaults, string? team,
        string? sourceSheetId = null)
    {
        if (row.Name is null || (row.PhoneDigits is null && row.Email is null))
        {
            Invalid++;
            return ImportRowOutcome.Invalid;
        }
        if (_known.IsDuplicate(team, row))
        {
            Duplicated++;
            return ImportRowOutcome.Duplicated;
        }

        var lead = ImportedLeadFactory.Build(row, sourceNote, defaults, Now, _regionByCode, _incomeRangeIds, _sourcePageIds);
        lead.AssignTeam(team);
        if (sourceSheetId is not null) lead.MarkImportedFrom(sourceSheetId);
        _unitOfWork.Repository<Lead>().Add(lead);
        _known.Add(team, row);
        Created++;
        var key = (defaults.StageId, defaults.OriginId);
        _createdBy[key] = _createdBy.GetValueOrDefault(key) + 1;
        return ImportRowOutcome.Created;
    }

    public void CountInvalid(int rows) => Invalid += rows;

    /// <summary>Soma os leads criados nos totais das etapas e das origens (os números do pipeline e dos relatórios).</summary>
    public async Task UpdateCountersAsync(CancellationToken cancellationToken)
    {
        foreach (var ((stageId, originId), count) in _createdBy)
        {
            (await _unitOfWork.GetRequiredAsync<Stage>(stageId, cancellationToken)).Add(count);
            (await _unitOfWork.GetRequiredAsync<Origin>(originId, cancellationToken)).AddLeads(count);
        }
        _createdBy.Clear();
    }
}

/// <summary>Monta o lead a partir de uma linha já interpretada (planilha do Meta, planilha enviada ou texto).</summary>
internal static class ImportedLeadFactory
{
    public static Lead Build(MetaAdsSheetRow row, string sourceNote, ImportedLeadDefaults defaults, DateTimeOffset now,
        Dictionary<string, string> regionByCode, HashSet<string> incomeRangeIds, HashSet<string> sourcePageIds)
    {
        var campaign = row.CampaignName?.Trim();
        // A campanha pode trazer só o código bruto do Meta (c:5264...): a tabela de conversão das Configurações dá a região.
        string? region = campaign is null
            ? null
            : campaign.StartsWith("c:", StringComparison.OrdinalIgnoreCase)
                ? regionByCode.GetValueOrDefault(campaign)
                : campaign;
        var incomeRangeId = MetaAdsAnswers.IncomeRangeId(row.Income);
        var sourcePageId = row.CampaignId is { } id && sourcePageIds.Contains($"meta-sheets-c-{id}") ? $"meta-sheets-c-{id}" : null;

        var notes = new List<string> { sourceNote };
        if (campaign is not null) notes.Add($"Campanha: {campaign}.");
        if (row.Objective is not null) notes.Add($"Objetivo: {row.Objective}.");
        if (row.Income is not null) notes.Add($"Renda informada: {row.Income}.");
        if (row.Notes is not null) notes.Add(row.Notes);

        var data = new LeadData(
            StageId: defaults.StageId,
            Name: Truncate(row.Name, 200)!,
            Temperature: defaults.Temperature,
            Awareness: defaults.Awareness,
            TypologyId: null,
            PrimaryPhone: row.PhoneDigits is null ? "Sem telefone" : MetaAdsSheetReader.FormatPhone(row.PhoneDigits),
            SecondaryPhone: null,
            IncomeRangeId: incomeRangeId is not null && incomeRangeIds.Contains(incomeRangeId) ? incomeRangeId : null,
            OriginId: defaults.OriginId,
            SourcePageId: sourcePageId,
            ReferredBy: null,
            BrokerId: defaults.BrokerId,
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
}
