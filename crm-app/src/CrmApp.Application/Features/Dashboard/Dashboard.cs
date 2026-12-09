using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.Dashboard;

/// <summary>Consolidado diário da equipe. <c>stagePassages</c> e <c>originLeads</c> saem como mapas chave → quantidade.</summary>
public sealed record DashboardDailyDto(string Id, DateOnly Date, int LeadsReceived, int HotLeads,
    IReadOnlyDictionary<string, int> StagePassages, IReadOnlyDictionary<string, int> OriginLeads);

public sealed record BrokerDailyDto(string Id, DateOnly Date, string BrokerId, int LeadsReceived,
    IReadOnlyDictionary<string, int> StagePassages);

public sealed record BrokerStatsDto(string Id, int ActiveLeads, int HotLeads, int Closings);

public sealed record GetDashboardDailyQuery(DateOnly? From, DateOnly? To) : IQuery<IReadOnlyList<DashboardDailyDto>>;

public sealed record GetBrokerDailyQuery(DateOnly? From, DateOnly? To, string? BrokerId) : IQuery<IReadOnlyList<BrokerDailyDto>>;

public sealed record GetBrokerStatsQuery : IQuery<IReadOnlyList<BrokerStatsDto>>;

internal sealed class DashboardQueryHandlers(IReadDbContext db, ICurrentAccess currentAccess) :
    IQueryHandler<GetDashboardDailyQuery, IReadOnlyList<DashboardDailyDto>>,
    IQueryHandler<GetBrokerDailyQuery, IReadOnlyList<BrokerDailyDto>>,
    IQueryHandler<GetBrokerStatsQuery, IReadOnlyList<BrokerStatsDto>>
{
    public async Task<IReadOnlyList<DashboardDailyDto>> Handle(GetDashboardDailyQuery query, CancellationToken cancellationToken)
    {
        var metrics = db.Query<DashboardDailyMetric>();
        if (query.From is { } from) metrics = metrics.Where(m => m.Date >= from);
        if (query.To is { } to) metrics = metrics.Where(m => m.Date <= to);

        var rows = await metrics.OrderBy(m => m.Date).ToListAsync(cancellationToken);
        return rows.Select(m => new DashboardDailyDto(m.Id, m.Date, m.LeadsReceived, m.HotLeads,
            m.StagePassages.ToDictionary(p => p.StageId, p => p.Count),
            m.OriginLeads.ToDictionary(o => o.OriginId, o => o.Count))).ToList();
    }

    public async Task<IReadOnlyList<BrokerDailyDto>> Handle(GetBrokerDailyQuery query, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var metrics = db.Query<BrokerDailyMetric>();
        // Corretor: só as métricas dele.
        if (access.IsBroker) metrics = metrics.Where(m => m.BrokerId == access.BrokerId);
        if (query.From is { } from) metrics = metrics.Where(m => m.Date >= from);
        if (query.To is { } to) metrics = metrics.Where(m => m.Date <= to);
        if (query.BrokerId is not null) metrics = metrics.Where(m => m.BrokerId == query.BrokerId);

        var rows = await metrics.OrderBy(m => m.Date).ThenBy(m => m.BrokerId).ToListAsync(cancellationToken);
        return rows.Select(m => new BrokerDailyDto(m.Id, m.Date, m.BrokerId, m.LeadsReceived,
            m.StagePassages.ToDictionary(p => p.StageId, p => p.Count))).ToList();
    }

    public async Task<IReadOnlyList<BrokerStatsDto>> Handle(GetBrokerStatsQuery query, CancellationToken cancellationToken) =>
        await db.Query<BrokerStats>().OrderBy(s => s.Id)
            .Select(s => new BrokerStatsDto(s.Id, s.ActiveLeads, s.HotLeads, s.Closings)).ToListAsync(cancellationToken);
}
