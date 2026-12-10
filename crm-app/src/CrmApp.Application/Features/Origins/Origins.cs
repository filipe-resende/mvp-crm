using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Entities;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.Origins;

public sealed record OriginDto(string Id, string Name, int LeadCount);

public sealed record GetOriginsQuery : IQuery<IReadOnlyList<OriginDto>>;

public sealed record GetOriginByIdQuery(string Id) : IQuery<OriginDto>;

public sealed record UpdateOriginCommand : ICommand<OriginDto>
{
    public string Id { get; init; } = string.Empty;
    public Optional<string> Name { get; init; }
    public Optional<int> LeadCount { get; init; }
}

/// <summary>Origens com o total real de leads de cada uma, contando só os leads que quem pede pode ver.</summary>
internal sealed class GetOriginsQueryHandler(IReadDbContext db, ICurrentAccess currentAccess)
    : IQueryHandler<GetOriginsQuery, IReadOnlyList<OriginDto>>
{
    public async Task<IReadOnlyList<OriginDto>> Handle(GetOriginsQuery query, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var totals = await db.Query<Lead>().VisibleTo(access).GroupBy(l => l.OriginId)
            .Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(g => g.Key, g => g.Count, cancellationToken);
        return (await db.Query<Origin>().ToListAsync(cancellationToken))
            .Select(o => new OriginDto(o.Id, o.Name, totals.GetValueOrDefault(o.Id)))
            .OrderByDescending(o => o.LeadCount).ThenBy(o => o.Name).ToList();
    }
}

internal sealed class GetOriginByIdQueryHandler(IReadDbContext db) : IQueryHandler<GetOriginByIdQuery, OriginDto>
{
    public async Task<OriginDto> Handle(GetOriginByIdQuery query, CancellationToken cancellationToken) =>
        await db.Query<Origin>().Where(o => o.Id == query.Id)
            .Select(o => new OriginDto(o.Id, o.Name, o.LeadCount)).FirstOrDefaultAsync(cancellationToken)
        ?? throw new NotFoundException(nameof(Origin), query.Id);
}

internal sealed class UpdateOriginCommandValidator : AbstractValidator<UpdateOriginCommand>
{
    public UpdateOriginCommandValidator()
    {
        this.WhenSent(x => x.Name, r => r.NotEmpty().MaximumLength(120));
        this.WhenSent(x => x.LeadCount, r => r.GreaterThanOrEqualTo(0));
    }
}

internal sealed class UpdateOriginCommandHandler(IUnitOfWork unitOfWork) : ICommandHandler<UpdateOriginCommand, OriginDto>
{
    public async Task<OriginDto> Handle(UpdateOriginCommand command, CancellationToken cancellationToken)
    {
        var origin = await unitOfWork.GetRequiredAsync<Origin>(command.Id, cancellationToken);
        if (command.Name.HasValue) origin.Rename(command.Name.Value);
        if (command.LeadCount.HasValue) origin.SetLeadCount(command.LeadCount.Value);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return new OriginDto(origin.Id, origin.Name, origin.LeadCount);
    }
}
