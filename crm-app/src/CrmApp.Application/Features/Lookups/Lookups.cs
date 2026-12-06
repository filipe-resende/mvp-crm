using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.Lookups;

// Tabelas de apoio somente leitura usadas nos formulários de lead.

public sealed record SourcePageDto(string Id, string Name);

public sealed record IncomeRangeDto(string Id, string Label, string ShortLabel, string Tone, int LeadCount);

public sealed record TypologyDto(string Id, string Name);

public sealed record GetSourcePagesQuery : IQuery<IReadOnlyList<SourcePageDto>>;

public sealed record GetIncomeRangesQuery : IQuery<IReadOnlyList<IncomeRangeDto>>;

public sealed record GetTypologiesQuery : IQuery<IReadOnlyList<TypologyDto>>;

internal sealed class LookupQueryHandlers(IReadDbContext db) :
    IQueryHandler<GetSourcePagesQuery, IReadOnlyList<SourcePageDto>>,
    IQueryHandler<GetIncomeRangesQuery, IReadOnlyList<IncomeRangeDto>>,
    IQueryHandler<GetTypologiesQuery, IReadOnlyList<TypologyDto>>
{
    public async Task<IReadOnlyList<SourcePageDto>> Handle(GetSourcePagesQuery query, CancellationToken cancellationToken) =>
        await db.Query<SourcePage>().OrderBy(s => s.Name)
            .Select(s => new SourcePageDto(s.Id, s.Name)).ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<IncomeRangeDto>> Handle(GetIncomeRangesQuery query, CancellationToken cancellationToken) =>
        await db.Query<IncomeRange>().OrderBy(i => i.Id)
            .Select(i => new IncomeRangeDto(i.Id, i.Label, i.ShortLabel, i.Tone, i.LeadCount)).ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<TypologyDto>> Handle(GetTypologiesQuery query, CancellationToken cancellationToken) =>
        await db.Query<Typology>().OrderBy(t => t.Id)
            .Select(t => new TypologyDto(t.Id, t.Name)).ToListAsync(cancellationToken);
}
