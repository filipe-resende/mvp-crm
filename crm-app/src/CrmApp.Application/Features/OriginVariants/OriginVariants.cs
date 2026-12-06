using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.OriginVariants;

public sealed record OriginVariantDto(string Id, string Name, int LeadCount, string SuggestedOriginId);

public sealed record GetOriginVariantsQuery : IQuery<IReadOnlyList<OriginVariantDto>>;

/// <summary>Remove a variante após ela ser unificada a uma origem oficial.</summary>
public sealed record DeleteOriginVariantCommand(string Id) : ICommand;

internal sealed class GetOriginVariantsQueryHandler(IReadDbContext db)
    : IQueryHandler<GetOriginVariantsQuery, IReadOnlyList<OriginVariantDto>>
{
    public async Task<IReadOnlyList<OriginVariantDto>> Handle(GetOriginVariantsQuery query, CancellationToken cancellationToken) =>
        await db.Query<OriginVariant>().OrderByDescending(v => v.LeadCount)
            .Select(v => new OriginVariantDto(v.Id, v.Name, v.LeadCount, v.SuggestedOriginId)).ToListAsync(cancellationToken);
}

internal sealed class DeleteOriginVariantCommandHandler(IUnitOfWork unitOfWork) : ICommandHandler<DeleteOriginVariantCommand, Unit>
{
    public async Task<Unit> Handle(DeleteOriginVariantCommand command, CancellationToken cancellationToken)
    {
        var variant = await unitOfWork.GetRequiredAsync<OriginVariant>(command.Id, cancellationToken);
        unitOfWork.Repository<OriginVariant>().Remove(variant);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}
