using System.Text.Json;
using CrmApp.Application.Abstractions.Services;
using CrmApp.Domain.Entities;
using CrmApp.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace CrmApp.Infrastructure.Persistence.Seed;

/// <summary>
/// Popula o banco a partir do db.json do crm-web (mesmos ids e valores). A carga principal só roda com o banco
/// vazio; módulos adicionados depois (como a agenda) são carregados à parte quando as suas tabelas estão vazias,
/// para que um banco já existente também receba os exemplos.
/// </summary>
public sealed class DbJsonSeeder(CrmDbContext db, IPasswordHasher hasher, ILogger<DbJsonSeeder> logger)
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public async Task SeedAsync(string dbJsonPath, CancellationToken cancellationToken = default)
    {
        var seedCore = !await db.Stages.AnyAsync(cancellationToken);
        var seedAgenda = !await db.Stands.AnyAsync(cancellationToken);
        var seedGoals = !await db.Goals.AnyAsync(cancellationToken);
        var seedLaunches = !await db.Launches.AnyAsync(cancellationToken);
        var seedProposals = !await db.Proposals.AnyAsync(cancellationToken);
        var seedCaixa = !await db.CaixaSettings.AnyAsync(cancellationToken);
        if (!seedCore && !seedAgenda && !seedGoals && !seedLaunches && !seedProposals && !seedCaixa)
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

        if (seedCore) SeedCore(data);
        if (seedAgenda) SeedAgenda(data);
        if (seedGoals) SeedGoals(data);
        if (seedLaunches) SeedLaunches(data);
        if (seedProposals)
        {
            // Só as propostas cujo lead existe: depois de uma limpeza dos leads de exemplo, a tabela vazia não traz de
            // volta propostas apontando para leads apagados (violaria a FK).
            var leadIds = seedCore
                ? data.Leads.Select(l => l.Id).ToHashSet()
                : (await db.Leads.Select(l => l.Id).ToListAsync(cancellationToken)).ToHashSet();
            SeedProposals(data, leadIds);
        }
        if (seedCaixa) SeedCaixaSettings(data);

        var rows = await db.SaveChangesAsync(cancellationToken);
        logger.LogInformation(
            "Seed concluído a partir de {Path}: {Rows} linhas gravadas (principal: {Core}, agenda: {Agenda}, metas: {Goals}, lançamentos: {Launches}, propostas: {Proposals}, parâmetros Caixa: {Caixa}).",
            dbJsonPath, rows, seedCore, seedAgenda, seedGoals, seedLaunches, seedProposals, seedCaixa);
    }

    /// <summary>
    /// Carga base, sem dados de exemplo: os cadastros sem os quais o sistema não funciona (etapas, origens, páginas de
    /// captação, faixas de renda, tipologias e stands, com os contadores zerados) e as configurações únicas (Meta Ads e
    /// Parâmetros Caixa). Com <paramref name="devUsers"/>, também os logins de teste (<c>@mvpcrm.dev</c>, os da tela de
    /// login em <c>pnpm dev</c>) com as contas da Equipe e os corretores ligados a eles. Como nos seeds por módulo, cada
    /// grupo só é criado com a tabela vazia (ou o registro único ausente): nada apagado depois volta sozinho.
    /// <paramref name="devUsersMustChangePassword"/>: os logins de teste precisam trocar a senha no primeiro acesso
    /// (servidor aberto na internet, onde a senha do db.json é conhecida).
    /// </summary>
    public async Task SeedBaseAsync(string dbJsonPath, bool catalogs, bool devUsers, CancellationToken cancellationToken = default,
        bool devUsersMustChangePassword = false)
    {
        if (!File.Exists(dbJsonPath))
        {
            logger.LogWarning("Carga base ignorada: arquivo {Path} não encontrado.", dbJsonPath);
            return;
        }

        SeedData data;
        await using (var stream = File.OpenRead(dbJsonPath))
            data = await JsonSerializer.DeserializeAsync<SeedData>(stream, JsonOptions, cancellationToken)
                   ?? throw new InvalidOperationException("db.json vazio ou inválido.");

        var created = new List<string>();
        if (catalogs)
        {
            if (!await db.Stages.AnyAsync(cancellationToken))
            {
                db.Stages.AddRange(data.Stages.Select(s => new Stage(s.Id, s.Order, s.Name, 0, s.Tone, s.AllowsBulkForward)));
                created.Add("etapas");
            }
            if (!await db.Origins.AnyAsync(cancellationToken))
            {
                db.Origins.AddRange(data.Origins.Select(o => new Origin(o.Id, o.Name, 0)));
                created.Add("origens");
            }
            if (!await db.SourcePages.AnyAsync(cancellationToken))
            {
                db.SourcePages.AddRange(data.SourcePages.Select(s => new SourcePage(s.Id, s.Name)));
                created.Add("páginas de captação");
            }
            if (!await db.IncomeRanges.AnyAsync(cancellationToken))
            {
                db.IncomeRanges.AddRange(data.IncomeRanges.Select(i => new IncomeRange(i.Id, i.Label, i.ShortLabel, i.Tone, 0)));
                created.Add("faixas de renda");
            }
            if (!await db.Typologies.AnyAsync(cancellationToken))
            {
                db.Typologies.AddRange(data.Typologies.Select(t => new Typology(t.Id, t.Name)));
                created.Add("tipologias");
            }
            if (!await db.Stands.AnyAsync(cancellationToken))
            {
                db.Stands.AddRange((data.Stands ?? []).Select(s => new Stand(s.Id, s.Name)));
                created.Add("stands");
            }
            if (data.MetaAdsSettings is not null && !await db.MetaAdsSettings.AnyAsync(cancellationToken))
            {
                SeedMetaAdsSettings(data);
                created.Add("configuração do Meta Ads");
            }
            if (data.CaixaSettings is not null && !await db.CaixaSettings.AnyAsync(cancellationToken))
            {
                SeedCaixaSettings(data);
                created.Add("Parâmetros Caixa");
            }
            await db.SaveChangesAsync(cancellationToken);
        }

        if (devUsers && !await db.Users.AnyAsync(cancellationToken))
        {
            await SeedDevUsersAsync(data, devUsersMustChangePassword, cancellationToken);
            created.Add("logins de teste");
        }

        if (created.Count == 0)
            logger.LogInformation("Carga base: nada a criar.");
        else
            logger.LogInformation("Carga base concluída a partir de {Path}: {Created}.", dbJsonPath, string.Join(", ", created));
    }

    /// <summary>
    /// Logins de teste (<c>@mvpcrm.dev</c>, senha do db.json), a conta da Equipe de cada um (cargo e equipe) e o
    /// cadastro de corretor ligado à conta. As contas dos gerentes vão antes das dos corretores (FK <c>ManagerId</c>).
    /// </summary>
    private async Task SeedDevUsersAsync(SeedData data, bool mustChangePassword, CancellationToken cancellationToken)
    {
        var users = data.Users.Where(u => u.Email.EndsWith(DevLoginDomain, StringComparison.OrdinalIgnoreCase)).ToList();
        var userIds = users.Select(u => u.Id).ToHashSet();
        var accounts = data.Accounts.Where(a => a.UserId is not null && userIds.Contains(a.UserId)).ToList();
        var accountIds = accounts.Select(a => a.Id).ToHashSet();

        var brokerIds = accounts.Select(a => a.BrokerId).OfType<string>().ToHashSet();
        var existingBrokers = (await db.Brokers.Select(b => b.Id).ToListAsync(cancellationToken)).ToHashSet();
        db.Brokers.AddRange(data.Brokers.Where(b => brokerIds.Contains(b.Id) && !existingBrokers.Contains(b.Id))
            .Select(b => new Broker(b.Id, b.Name, b.ShortName)));

        foreach (var u in users)
        {
            var user = new User(u.Id, u.Name, u.Email, hasher.Hash(u.Password), u.Role, u.Phone, u.Creci, u.WhatsappConnected);
            if (mustChangePassword) user.RequirePasswordChange();
            db.Users.Add(user);
        }
        await db.SaveChangesAsync(cancellationToken);

        var existingAccounts = (await db.Accounts.Select(a => a.Id).ToListAsync(cancellationToken)).ToHashSet();
        foreach (var group in accounts.Where(a => !existingAccounts.Contains(a.Id)).GroupBy(a => a.ManagerId is null).OrderByDescending(g => g.Key))
        {
            db.Accounts.AddRange(group.Select(a =>
            {
                var account = new Account(a.Id, a.Name, a.Email, a.Role, a.Status, a.Phone, a.Creci, a.CreatedAt,
                    a.BrokerId, a.UserId, a.PasswordResetRequestedAt);
                // Gerente fora dos logins de teste não existe neste banco: a conta fica sem equipe.
                account.AssignManager(a.ManagerId is not null && accountIds.Contains(a.ManagerId) ? a.ManagerId : null);
                return account;
            }));
            await db.SaveChangesAsync(cancellationToken);
        }
    }

    private const string DevLoginDomain = "@mvpcrm.dev";

    /// <summary>Configuração única do Meta Ads (app, intervalo de leitura, regiões das campanhas).</summary>
    private void SeedMetaAdsSettings(SeedData data)
    {
        if (data.MetaAdsSettings is not { } m) return;
        db.MetaAdsSettings.Add(new MetaAdsSettings(m.AppId, m.ApiVersion, m.SyncIntervalMinutes,
            m.CampaignRegions.Select(r => new CampaignRegion(r.Code, r.Region)), m.FacebookPageConnected,
            m.WebhookCallbackUrl, m.OauthRedirectPath, m.VerifyTokenName, m.AppSecretConfigured));
    }

    /// <summary>Parâmetros Caixa (configuração única do montador de propostas).</summary>
    private void SeedCaixaSettings(SeedData data)
    {
        if (data.CaixaSettings is not { } c) return;
        db.CaixaSettings.Add(new CaixaSettings(new CaixaSettingsData(c.PricePercent, c.SacPercent, c.SbpeAnnualRate,
            c.SbpeMaxTermMonths, c.ConstructionMonthlyRate, c.PostConstructionMonthlyRate, c.DefaultFinancedPercent,
            c.MaxIncomeCommitment, c.McmvBands), c.UpdatedAt));
    }

    /// <summary>Propostas comerciais. Dependem dos corretores, leads e lançamentos já existentes no banco.</summary>
    private void SeedProposals(SeedData data, HashSet<string> leadIds) =>
        db.Proposals.AddRange((data.Proposals ?? []).Where(p => p.LeadId is null || leadIds.Contains(p.LeadId)).Select(p => new Proposal(p.Id,
            new ProposalData(p.Table, p.LaunchId, p.DevelopmentName, p.Unit, p.Typology, p.ParkingSpaces, p.LeadId,
                p.ClientName, p.ClientPhone, p.BrokerId, p.ListPrice, p.SalePrice, p.ItbiBonus, p.Notes), p.Status,
            p.CreatedAt)));

    /// <summary>Lançamentos e as unidades do espelho de vendas (módulo Lançamentos). Não depende de outros módulos.</summary>
    private void SeedLaunches(SeedData data)
    {
        db.Launches.AddRange((data.Launches ?? []).Select(l => new Launch(l.Id,
            new LaunchData(l.Name, l.Status, l.Neighborhood, l.City, l.State, l.Address, l.DeliveryForecast, l.PriceFrom,
                l.ConstructionProgress, l.AreaMin, l.AreaMax, l.BedroomsMin, l.BedroomsMax, l.ParkingMin, l.ParkingMax,
                l.Description, l.CoverImageUrl, l.Amenities ?? [], l.Differentials ?? [], l.IsFeatured), l.CreatedAt)));
        db.LaunchUnits.AddRange((data.LaunchUnits ?? []).Select(u =>
            new LaunchUnit(u.Id, u.LaunchId, u.Code, u.Area, u.Price, u.Status)));
    }

    /// <summary>Metas mensais (módulo Geração de Demanda). As individuais dependem dos usuários já existentes.</summary>
    private void SeedGoals(SeedData data) =>
        db.Goals.AddRange((data.Goals ?? []).Select(g => new Goal(g.Id, g.Month, g.Scope, g.UserId, g.VgvTarget,
            g.VisitsTarget, g.FoldersTarget, g.UpdatedAt)));

    /// <summary>Stands e agendamentos (módulo Agenda). Depende dos leads e corretores já existentes no banco.</summary>
    private void SeedAgenda(SeedData data)
    {
        db.Stands.AddRange((data.Stands ?? []).Select(s => new Stand(s.Id, s.Name)));
        db.Appointments.AddRange((data.Appointments ?? []).Select(a => new Appointment(a.Id,
            new AppointmentData(a.Title, a.Kind, a.StandId, a.LeadId, a.BrokerId, a.ScheduledAt, a.DurationMinutes,
                a.Notes, a.AlertMinutes), a.Status, a.CreatedAt)));
    }

    private void SeedCore(SeedData data)
    {
        db.Users.AddRange(data.Users.Select(u => new User(u.Id, u.Name, u.Email, hasher.Hash(u.Password), u.Role,
            u.Phone, u.Creci, u.WhatsappConnected)));
        db.Stages.AddRange(data.Stages.Select(s => new Stage(s.Id, s.Order, s.Name, s.Total, s.Tone, s.AllowsBulkForward)));
        db.Brokers.AddRange(data.Brokers.Select(b => new Broker(b.Id, b.Name, b.ShortName)));
        db.Origins.AddRange(data.Origins.Select(o => new Origin(o.Id, o.Name, o.LeadCount)));
        db.SourcePages.AddRange(data.SourcePages.Select(s => new SourcePage(s.Id, s.Name)));
        db.IncomeRanges.AddRange(data.IncomeRanges.Select(i => new IncomeRange(i.Id, i.Label, i.ShortLabel, i.Tone, i.LeadCount)));
        db.Typologies.AddRange(data.Typologies.Select(t => new Typology(t.Id, t.Name)));
        db.OriginVariants.AddRange(data.OriginVariants.Select(v => new OriginVariant(v.Id, v.Name, v.LeadCount, v.SuggestedOriginId)));

        db.Leads.AddRange(data.Leads.Select(l =>
        {
            var lead = new Lead(l.Id, new LeadData(l.StageId, l.Name, l.Temperature, l.Awareness, l.TypologyId,
                l.PrimaryPhone, l.SecondaryPhone, l.IncomeRangeId, l.OriginId, l.SourcePageId, l.ReferredBy, l.BrokerId,
                l.Email, l.Region, l.Purpose, l.BudgetRange, l.DownPayment, l.Timeframe, l.PaymentMethod, l.Notes),
                l.CreatedAt);
            lead.AssignTeam(l.ManagerId);
            return lead;
        }));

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
        db.Accounts.AddRange(data.Accounts.Select(a =>
        {
            var account = new Account(a.Id, a.Name, a.Email, a.Role, a.Status, a.Phone, a.Creci, a.CreatedAt,
                a.BrokerId, a.UserId, a.PasswordResetRequestedAt);
            account.AssignManager(a.ManagerId);
            return account;
        }));
        db.InviteCodes.AddRange(data.InviteCodes.Select(i => new InviteCode(i.Id, i.Code, i.Uses, i.MaxUses, i.IsDefault,
            i.CreatedAt, i.RevokedAt)));
        db.RouletteDays.AddRange(data.RouletteDays.Select(r => new RouletteDay(r.Id, r.Date, r.BrokerIds, r.NextIndex,
            r.DistributedCount, r.UpdatedAt, managerId: r.ManagerId)));

        SeedMetaAdsSettings(data);

        // Planilha de cada equipe (Id = conta do gerente).
        db.TeamSheets.AddRange((data.TeamSheets ?? []).Select(t => new TeamSheet(t.Id, t.SheetId, t.MainTab,
            t.ExtraTabs.Select(x => new SheetTab(x.Name, x.Active)),
            t.LastSync is { } l ? new MetaAdsSyncResult(l.At, l.Mode, l.Provider, l.Imported, l.Duplicated, l.Errors) : null)));
        // A planilha colada pelo link também é uma das planilhas lidas da equipe.
        db.LeadSheets.AddRange((data.TeamSheets ?? []).Where(t => !string.IsNullOrWhiteSpace(t.SheetId))
            .Select(t => new LeadSheet(t.SheetId!, t.Id, LeadSheet.ByLink, t.LastSync?.At ?? DateTimeOffset.UnixEpoch)));
    }

    // Formato do db.json (somente para leitura do seed).
    private sealed record SeedData(
        List<UserSeed> Users, List<StageSeed> Stages, List<NamedSeed> Brokers, List<OriginSeed> Origins,
        List<NamedSeed> SourcePages, List<IncomeRangeSeed> IncomeRanges, List<NamedSeed> Typologies,
        List<LeadSeed> Leads, List<DashboardDailySeed> DashboardDaily, List<BrokerDailySeed> BrokerDaily,
        List<QueueItemSeed> DailyQueue, List<InteractionSeed> Interactions, List<SaleSeed> Sales,
        List<DutyShiftSeed> DutySchedule, List<LeadHistorySeed> LeadHistory, List<LeadImportSeed> LeadImports,
        List<AccountSeed> Accounts, List<InviteCodeSeed> InviteCodes, List<RouletteDaySeed> RouletteDays,
        MetaAdsSeed? MetaAdsSettings, List<OriginVariantSeed> OriginVariants, List<BrokerStatsSeed> BrokerStats,
        List<NamedSeed>? Stands, List<AppointmentSeed>? Appointments, List<GoalSeed>? Goals,
        List<LaunchSeed>? Launches, List<LaunchUnitSeed>? LaunchUnits, List<ProposalSeed>? Proposals,
        CaixaSettingsSeed? CaixaSettings, List<TeamSheetSeed>? TeamSheets);

    private sealed record CaixaSettingsSeed(decimal PricePercent, decimal SacPercent, decimal SbpeAnnualRate,
        int SbpeMaxTermMonths, decimal ConstructionMonthlyRate, decimal PostConstructionMonthlyRate,
        decimal DefaultFinancedPercent, decimal MaxIncomeCommitment, List<McmvBand> McmvBands, DateTimeOffset UpdatedAt);

    private sealed record ProposalSeed(string Id, string Table, string Status, string? LaunchId, string? DevelopmentName,
        string Unit, string? Typology, string? ParkingSpaces, string? LeadId, string? ClientName, string? ClientPhone,
        string BrokerId, decimal? ListPrice, decimal SalePrice, bool ItbiBonus, string? Notes, DateTimeOffset CreatedAt);

    private sealed record LaunchSeed(string Id, string Name, string Status, string Neighborhood, string City, string State,
        string? Address, string? DeliveryForecast, decimal? PriceFrom, int ConstructionProgress, decimal? AreaMin,
        decimal? AreaMax, int? BedroomsMin, int? BedroomsMax, int? ParkingMin, int? ParkingMax, string? Description,
        string? CoverImageUrl, List<string>? Amenities, List<string>? Differentials, bool IsFeatured,
        DateTimeOffset CreatedAt);

    private sealed record LaunchUnitSeed(string Id, string LaunchId, string Code, decimal? Area, decimal? Price, string Status);

    private sealed record GoalSeed(string Id, string Month, string Scope, string? UserId, decimal VgvTarget,
        int VisitsTarget, int FoldersTarget, DateTimeOffset UpdatedAt);

    private sealed record AppointmentSeed(string Id, string Title, string Kind, string Status, string StandId, string LeadId,
        string? BrokerId, DateTimeOffset ScheduledAt, int DurationMinutes, string? Notes, List<int> AlertMinutes,
        DateTimeOffset CreatedAt);

    private sealed record UserSeed(string Id, string Name, string Email, string Password, string Role, string? Phone, string? Creci, bool WhatsappConnected);
    private sealed record StageSeed(string Id, int Order, string Name, int Total, string Tone, bool AllowsBulkForward);
    private sealed record NamedSeed(string Id, string Name, string ShortName = "");
    private sealed record OriginSeed(string Id, string Name, int LeadCount);
    private sealed record IncomeRangeSeed(string Id, string Label, string ShortLabel, string Tone, int LeadCount);
    private sealed record LeadSeed(string Id, string StageId, string Name, string Temperature, string Awareness, string? TypologyId,
        string PrimaryPhone, string? SecondaryPhone, string? IncomeRangeId, string OriginId, string? SourcePageId, string? ReferredBy,
        string? BrokerId, DateTimeOffset CreatedAt, string? Email, string? Region, string? Purpose, string? BudgetRange,
        string? DownPayment, string? Timeframe, string? PaymentMethod, string? Notes, string? ManagerId = null);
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
        DateTimeOffset CreatedAt, string? BrokerId, string? UserId, DateTimeOffset? PasswordResetRequestedAt,
        string? ManagerId = null);
    private sealed record InviteCodeSeed(string Id, string Code, int Uses, int MaxUses, bool IsDefault, DateTimeOffset CreatedAt, DateTimeOffset? RevokedAt);
    private sealed record RouletteDaySeed(string Id, DateOnly Date, List<string> BrokerIds, int NextIndex, int DistributedCount,
        DateTimeOffset UpdatedAt, string? ManagerId = null);
    private sealed record SyncSeed(DateTimeOffset At, string Mode, string Provider, int Imported, int Duplicated, int Errors);
    private sealed record TabSeed(string Name, bool Active);
    private sealed record RegionSeed(string Code, string Region);
    private sealed record MetaAdsSeed(string AppId, string ApiVersion, int SyncIntervalMinutes, List<RegionSeed> CampaignRegions,
        bool FacebookPageConnected, string WebhookCallbackUrl, string OauthRedirectPath, string VerifyTokenName,
        bool AppSecretConfigured);
    private sealed record TeamSheetSeed(string Id, string? SheetId, string MainTab, List<TabSeed> ExtraTabs, SyncSeed? LastSync);
    private sealed record OriginVariantSeed(string Id, string Name, int LeadCount, string SuggestedOriginId);
    private sealed record BrokerStatsSeed(string Id, int ActiveLeads, int HotLeads, int Closings);
}
