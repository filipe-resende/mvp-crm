using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.Leads;

/// <summary>Lista leads com filtros opcionais (equivalente a /leads?stageId=...&amp;originId=...).</summary>
public sealed record GetLeadsQuery(string? StageId, string? OriginId, string? BrokerId) : IQuery<IReadOnlyList<LeadDto>>;

public sealed record GetLeadByIdQuery(string Id) : IQuery<LeadDto>;

internal sealed class GetLeadsQueryHandler(IReadDbContext db) : IQueryHandler<GetLeadsQuery, IReadOnlyList<LeadDto>>
{
    public async Task<IReadOnlyList<LeadDto>> Handle(GetLeadsQuery query, CancellationToken cancellationToken)
    {
        var leads = db.Query<Lead>();
        if (query.StageId is not null) leads = leads.Where(l => l.StageId == query.StageId);
        if (query.OriginId is not null) leads = leads.Where(l => l.OriginId == query.OriginId);
        if (query.BrokerId is not null) leads = leads.Where(l => l.BrokerId == query.BrokerId);

        var result = await leads.OrderByDescending(l => l.CreatedAt).ToListAsync(cancellationToken);
        return result.Select(l => l.ToDto()).ToList();
    }
}

internal sealed class GetLeadByIdQueryHandler(IReadDbContext db) : IQueryHandler<GetLeadByIdQuery, LeadDto>
{
    public async Task<LeadDto> Handle(GetLeadByIdQuery query, CancellationToken cancellationToken)
    {
        var lead = await db.Query<Lead>().FirstOrDefaultAsync(l => l.Id == query.Id, cancellationToken)
                   ?? throw new NotFoundException(nameof(Lead), query.Id);
        return lead.ToDto();
    }
}
