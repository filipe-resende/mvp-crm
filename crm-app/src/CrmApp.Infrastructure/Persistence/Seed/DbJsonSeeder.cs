using System.Text.Json;
using CrmApp.Application.Abstractions.Services;
using CrmApp.Domain.Entities;
using CrmApp.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace CrmApp.Infrastructure.Persistence.Seed;

/// <summary>
/// Popula o banco a partir do db.json do crm-web (mesmos ids e valores), apenas quando o banco está vazio.
/// </summary>
public sealed class DbJsonSeeder(CrmDbContext db, IPasswordHasher hasher, ILogger<DbJsonSeeder> logger)
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public async Task SeedAsync(string dbJsonPath, CancellationToken cancellationToken = default)
    {
        if (await db.Stages.AnyAsync(cancellationToken))
        {
            logger.LogInformation("Seed ignorado: o banco já possui dados.");
            return;
        }

        if (!File.Exists(dbJsonPath))
        {
            logger.LogWarning("Seed ignorado: arquivo {Path} não encontrado.", dbJsonPath);
            return;
        }

        await using var stream = File.OpenRead(dbJsonPath);
        var data = await JsonSerializer.DeserializeAsync<SeedData>(stream, JsonOptions, cancellationToken)
                   ?? throw new InvalidOperationException("db.json vazio ou inválido.");

        db.Users.AddRange(data.Users.Select(u => new User(u.Id, u.Name, u.Email, hasher.Hash(u.Password), u.Role,
            u.Phone, u.Creci, u.WhatsappConnected)));
        db.Stages.AddRange(data.Stages.Select(s => new Stage(s.Id, s.Order, s.Name, s.Total, s.Tone, s.AllowsBulkForward)));
        db.Brokers.AddRange(data.Brokers.Select(b => new Broker(b.Id, b.Name, b.ShortName)));
        db.Origins.AddRange(data.Origins.Select(o => new Origin(o.Id, o.Name, o.LeadCount)));
        db.SourcePages.AddRange(data.SourcePages.Select(s => new SourcePage(s.Id, s.Name)));
        db.IncomeRanges.AddRange(data.IncomeRanges.Select(i => new IncomeRange(i.Id, i.Label, i.ShortLabel, i.Tone, i.LeadCount)));
        db.Typologies.AddRange(data.Typologies.Select(t => new Typology(t.Id, t.Name)));
        db.OriginVariants.AddRange(data.OriginVariants.Select(v => new OriginVariant(v.Id, v.Name, v.LeadCount, v.SuggestedOriginId)));

        db.Leads.AddRange(data.Leads.Select(l => new Lead(l.Id, new LeadData(l.StageId, l.Name, l.Temperature,
            l.Awareness, l.TypologyId, l.PrimaryPhone, l.SecondaryPhone, l.IncomeRangeId, l.OriginId, l.SourcePageId,
            l.ReferredBy, l.BrokerId, l.Email, l.Region, l.Purpose, l.BudgetRange, l.DownPayment, l.Timeframe,
            l.PaymentMethod, l.Notes), l.CreatedAt)));

        db.DashboardDaily.AddRange(data.DashboardDaily.Select(d => new DashboardDailyMetric(d.Id, d.Date, d.LeadsReceived,
            d.HotLeads, d.StagePassages.Select(p => new StagePassage(p.Key, p.Value)),
            d.OriginLeads.Select(o => new OriginLeadCount(o.Key, o.Value)))));
        db.BrokerDaily.AddRange(data.BrokerDaily.Select(d => new BrokerDailyMetric(d.Id, d.Date, d.BrokerId,
            d.LeadsReceived, d.StagePassages.Select(p => new StagePassage(p.Key, p.Value)))));
        db.BrokerStats.AddRange(data.BrokerStats.Select(s => new BrokerStats(s.Id, s.ActiveLeads, s.HotLeads, s.Closings)));

        db.DailyQueue.AddRange(data.DailyQueue.Select(q => new QueueItem(q.Id, q.Kind, q.BrokerId, q.LeadName, q.Phone,
            q.StageId, q.DueDate, q.LastContactAt, q.CompletedAt)));
        db.Interactions.AddRange(data.Interactions.Select(i => new Interaction(i.Id, i.QueueItemId, i.BrokerId, i.Kind, i.CreatedAt)));
        db.Sales.AddRange(data.Sales.Select(s => new Sale(s.Id, s.BrokerId, s.LeadName, s.Value, s.ClosedAt)));
        db.DutySchedule.AddRange(data.DutySchedule.Select(d => new DutyShift(d.Id, d.Date, d.BrokerIds)));

        db.LeadHistory.AddRange(data.LeadHistory.Select(h => new LeadHistoryEntry(h.Id, h.Name, h.Phone, h.BrokerId,
            h.OriginId, h.Temperature, h.Awareness, h.StageId, h.CreatedAt, h.FirstContactAt, h.LastContactAt,
            h.ScheduledAt, h.VisitScheduledFor, h.VisitedAt, h.NegotiationAt, h.ClosedAt, h.SaleValue, h.Region,
            h.Redistributed)));

        db.LeadImports.AddRange(data.LeadImports.Select(i => new LeadImport(i.Id, i.Source, i.Status, i.FileName,
            i.FileSize, i.Content, i.RequestedBy, i.RequestedAt,
            i.Summary is null ? null : new LeadImportSummary(i.Summary.Created, i.Summary.Duplicated, i.Summary.Invalid))));
        db.Accounts.AddRange(data.Accounts.Select(a => new Account(a.Id, a.Name, a.Email, a.Role, a.Status, a.Phone,
            a.Creci, a.CreatedAt, a.BrokerId, a.UserId, a.PasswordResetRequestedAt)));
        db.InviteCodes.AddRange(data.InviteCodes.Select(i => new InviteCode(i.Id, i.Code, i.Uses, i.MaxUses, i.IsDefault,
            i.CreatedAt, i.RevokedAt)));
        db.RouletteDays.AddRange(data.RouletteDays.Select(r => new RouletteDay(r.Id, r.Date, r.BrokerIds, r.NextIndex,
            r.DistributedCount, r.UpdatedAt)));

        if (data.MetaAdsSettings is { } m)
        {
            db.MetaAdsSettings.Add(new MetaAdsSettings(m.AppId, m.ApiVersion, m.SyncIntervalMinutes,
                m.LastSync is { } l ? new MetaAdsSyncResult(l.At, l.Mode, l.Provider, l.Imported, l.Duplicated, l.Errors) : null,
                m.MainTab, m.ExtraTabs.Select(t => new SheetTab(t.Name, t.Active)),
                m.CampaignRegions.Select(r => new CampaignRegion(r.Code, r.Region)), m.FacebookPageConnected,
                m.WebhookCallbackUrl, m.OauthRedirectPath, m.VerifyTokenName, m.AppSecretConfigured));
        }

        var rows = await db.SaveChangesAsync(cancellationToken);
        logger.LogInformation("Seed concluído a partir de {Path}: {Rows} linhas gravadas.", dbJsonPath, rows);
    }

    // Formato do db.json (somente para leitura do seed).
    private sealed record SeedData(
        List<UserSeed> Users, List<StageSeed> Stages, List<NamedSeed> Brokers, List<OriginSeed> Origins,
        List<NamedSeed> SourcePages, List<IncomeRangeSeed> IncomeRanges, List<NamedSeed> Typologies,
        List<LeadSeed> Leads, List<DashboardDailySeed> DashboardDaily, List<BrokerDailySeed> BrokerDaily,
        List<QueueItemSeed> DailyQueue, List<InteractionSeed> Interactions, List<SaleSeed> Sales,
        List<DutyShiftSeed> DutySchedule, List<LeadHistorySeed> LeadHistory, List<LeadImportSeed> LeadImports,
        List<AccountSeed> Accounts, List<InviteCodeSeed> InviteCodes, List<RouletteDaySeed> RouletteDays,
        MetaAdsSeed? MetaAdsSettings, List<OriginVariantSeed> OriginVariants, List<BrokerStatsSeed> BrokerStats);

    private sealed record UserSeed(string Id, string Name, string Email, string Password, string Role, string? Phone, string? Creci, bool WhatsappConnected);
    private sealed record StageSeed(string Id, int Order, string Name, int Total, string Tone, bool AllowsBulkForward);
    private sealed record NamedSeed(string Id, string Name, string ShortName = "");
    private sealed record OriginSeed(string Id, string Name, int LeadCount);
    private sealed record IncomeRangeSeed(string Id, string Label, string ShortLabel, string Tone, int LeadCount);
    private sealed record LeadSeed(string Id, string StageId, string Name, string Temperature, string Awareness, string? TypologyId,
        string PrimaryPhone, string? SecondaryPhone, string? IncomeRangeId, string OriginId, string? SourcePageId, string? ReferredBy,
        string? BrokerId, DateTimeOffset CreatedAt, string? Email, string? Region, string? Purpose, string? BudgetRange,
        string? DownPayment, string? Timeframe, string? PaymentMethod, string? Notes);
    private sealed record DashboardDailySeed(string Id, DateOnly Date, int LeadsReceived, int HotLeads,
        Dictionary<string, int> StagePassages, Dictionary<string, int> OriginLeads);
    private sealed record BrokerDailySeed(string Id, DateOnly Date, string BrokerId, int LeadsReceived, Dictionary<string, int> StagePassages);
    private sealed record QueueItemSeed(string Id, string Kind, string? BrokerId, string? LeadName, string? Phone, string? StageId,
        DateOnly? DueDate, DateTimeOffset? LastContactAt, DateTimeOffset? CompletedAt);
    private sealed record InteractionSeed(string Id, string QueueItemId, string? BrokerId, string Kind, DateTimeOffset CreatedAt);
    private sealed record SaleSeed(string Id, string BrokerId, string LeadName, decimal Value, DateTimeOffset ClosedAt);
    private sealed record DutyShiftSeed(string Id, DateOnly Date, List<string> BrokerIds);
    private sealed record LeadHistorySeed(string Id, string Name, string Phone, string BrokerId, string OriginId, string Temperature,
        string Awareness, string StageId, DateTimeOffset CreatedAt, DateTimeOffset? FirstContactAt, DateTimeOffset? LastContactAt,
        DateTimeOffset? ScheduledAt, DateTimeOffset? VisitScheduledFor, DateTimeOffset? VisitedAt, DateTimeOffset? NegotiationAt,
        DateTimeOffset? ClosedAt, decimal? SaleValue, string? Region, bool Redistributed);
    private sealed record SummarySeed(int Created, int Duplicated, int Invalid);
    private sealed record LeadImportSeed(string Id, string Source, string Status, string? FileName, long? FileSize, string? Content,
        string RequestedBy, DateTimeOffset RequestedAt, SummarySeed? Summary);
    private sealed record AccountSeed(string Id, string Name, string? Email, string Role, string Status, string? Phone, string? Creci,
        DateTimeOffset CreatedAt, string? BrokerId, string? UserId, DateTimeOffset? PasswordResetRequestedAt);
    private sealed record InviteCodeSeed(string Id, string Code, int Uses, int MaxUses, bool IsDefault, DateTimeOffset CreatedAt, DateTimeOffset? RevokedAt);
    private sealed record RouletteDaySeed(string Id, DateOnly Date, List<string> BrokerIds, int NextIndex, int DistributedCount, DateTimeOffset UpdatedAt);
    private sealed record SyncSeed(DateTimeOffset At, string Mode, string Provider, int Imported, int Duplicated, int Errors);
    private sealed record TabSeed(string Name, bool Active);
    private sealed record RegionSeed(string Code, string Region);
    private sealed record MetaAdsSeed(string AppId, string ApiVersion, int SyncIntervalMinutes, SyncSeed? LastSync, string MainTab,
        List<TabSeed> ExtraTabs, List<RegionSeed> CampaignRegions, bool FacebookPageConnected, string WebhookCallbackUrl,
        string OauthRedirectPath, string VerifyTokenName, bool AppSecretConfigured);
    private sealed record OriginVariantSeed(string Id, string Name, int LeadCount, string SuggestedOriginId);
    private sealed record BrokerStatsSeed(string Id, int ActiveLeads, int HotLeads, int Closings);
}
