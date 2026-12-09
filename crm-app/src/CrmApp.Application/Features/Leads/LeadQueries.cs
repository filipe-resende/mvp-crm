using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.Leads;

/// <summary>
/// Lista os leads visíveis ao usuário (todas as equipes, a própria equipe ou os do corretor), com filtros opcionais.
/// <c>ManagerId</c> escolhe uma equipe (para quem vê todas).
/// </summary>
public sealed record GetLeadsQuery(string? StageId, string? OriginId, string? BrokerId, string? ManagerId = null)
    : IQuery<IReadOnlyList<LeadDto>>;

public sealed record GetLeadByIdQuery(string Id) : IQuery<LeadDto>;

internal sealed class GetLeadsQueryHandler(IReadDbContext db, ICurrentAccess currentAccess)
    : IQueryHandler<GetLeadsQuery, IReadOnlyList<LeadDto>>
{
    public async Task<IReadOnlyList<LeadDto>> Handle(GetLeadsQuery query, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var leads = db.Query<Lead>().VisibleTo(access);
        if (access.ResolveTeam(query.ManagerId) is { } team) leads = leads.Where(l => l.ManagerId == team);
        if (query.StageId is not null) leads = leads.Where(l => l.StageId == query.StageId);
        if (query.OriginId is not null) leads = leads.Where(l => l.OriginId == query.OriginId);
        if (query.BrokerId is not null) leads = leads.Where(l => l.BrokerId == query.BrokerId);

        var result = await leads.OrderByDescending(l => l.CreatedAt).ToListAsync(cancellationToken);
        return result.Select(l => l.ToDto()).ToList();
    }
}

internal sealed class GetLeadByIdQueryHandler(IReadDbContext db, ICurrentAccess currentAccess)
    : IQueryHandler<GetLeadByIdQuery, LeadDto>
{
    public async Task<LeadDto> Handle(GetLeadByIdQuery query, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var lead = await db.Query<Lead>().VisibleTo(access).FirstOrDefaultAsync(l => l.Id == query.Id, cancellationToken)
                   ?? throw new NotFoundException(nameof(Lead), query.Id);
        return lead.ToDto();
    }
}
