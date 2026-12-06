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

internal sealed class GetOriginsQueryHandler(IReadDbContext db) : IQueryHandler<GetOriginsQuery, IReadOnlyList<OriginDto>>
{
    public async Task<IReadOnlyList<OriginDto>> Handle(GetOriginsQuery query, CancellationToken cancellationToken) =>
        await db.Query<Origin>().OrderByDescending(o => o.LeadCount)
            .Select(o => new OriginDto(o.Id, o.Name, o.LeadCount)).ToListAsync(cancellationToken);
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
