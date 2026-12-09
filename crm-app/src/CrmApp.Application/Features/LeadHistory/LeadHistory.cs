using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.LeadHistory;

public sealed record LeadHistoryDto(
    string Id, string Name, string Phone, string BrokerId, string OriginId, string Temperature, string Awareness,
    string StageId, DateTimeOffset CreatedAt, DateTimeOffset? FirstContactAt, DateTimeOffset? LastContactAt,
    DateTimeOffset? ScheduledAt, DateTimeOffset? VisitScheduledFor, DateTimeOffset? VisitedAt,
    DateTimeOffset? NegotiationAt, DateTimeOffset? ClosedAt, decimal? SaleValue, string? Region, bool Redistributed);

/// <summary>Base histórica com filtros opcionais por corretor, origem, etapa e data de criação.</summary>
public sealed record GetLeadHistoryQuery(string? BrokerId, string? OriginId, string? StageId,
    DateTimeOffset? CreatedFrom, DateTimeOffset? CreatedTo) : IQuery<IReadOnlyList<LeadHistoryDto>>;

internal sealed class GetLeadHistoryQueryHandler(IReadDbContext db, ICurrentAccess currentAccess)
    : IQueryHandler<GetLeadHistoryQuery, IReadOnlyList<LeadHistoryDto>>
{
    public async Task<IReadOnlyList<LeadHistoryDto>> Handle(GetLeadHistoryQuery q, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var rows = db.Query<LeadHistoryEntry>();
        // Corretor: relatórios só com os leads dele.
        if (access.IsBroker) rows = rows.Where(h => h.BrokerId == access.BrokerId);
        if (q.BrokerId is not null) rows = rows.Where(h => h.BrokerId == q.BrokerId);
        if (q.OriginId is not null) rows = rows.Where(h => h.OriginId == q.OriginId);
        if (q.StageId is not null) rows = rows.Where(h => h.StageId == q.StageId);
        if (q.CreatedFrom is { } from) rows = rows.Where(h => h.CreatedAt >= from);
        if (q.CreatedTo is { } to) rows = rows.Where(h => h.CreatedAt <= to);

        return await rows.OrderBy(h => h.Id).Select(h => new LeadHistoryDto(
            h.Id, h.Name, h.Phone, h.BrokerId, h.OriginId, h.Temperature, h.Awareness, h.StageId, h.CreatedAt,
            h.FirstContactAt, h.LastContactAt, h.ScheduledAt, h.VisitScheduledFor, h.VisitedAt, h.NegotiationAt,
            h.ClosedAt, h.SaleValue, h.Region, h.Redistributed)).ToListAsync(cancellationToken);
    }
}
