using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Entities;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.Stages;

public sealed record StageDto(string Id, int Order, string Name, int Total, string Tone, bool AllowsBulkForward);

internal static class StageMapping
{
    public static StageDto ToDto(this Stage s) => new(s.Id, s.Order, s.Name, s.Total, s.Tone, s.AllowsBulkForward);
}

public sealed record GetStagesQuery : IQuery<IReadOnlyList<StageDto>>;

public sealed record GetStageByIdQuery(string Id) : IQuery<StageDto>;

/// <summary>PATCH /stages/{id}: hoje o crm-web ajusta apenas o contador <c>total</c>.</summary>
public sealed record UpdateStageCommand : ICommand<StageDto>
{
    public string Id { get; init; } = string.Empty;
    public Optional<int> Total { get; init; }
}

internal sealed class GetStagesQueryHandler(IReadDbContext db) : IQueryHandler<GetStagesQuery, IReadOnlyList<StageDto>>
{
    public async Task<IReadOnlyList<StageDto>> Handle(GetStagesQuery query, CancellationToken cancellationToken) =>
        (await db.Query<Stage>().OrderBy(s => s.Order).ToListAsync(cancellationToken)).Select(s => s.ToDto()).ToList();
}

internal sealed class GetStageByIdQueryHandler(IReadDbContext db) : IQueryHandler<GetStageByIdQuery, StageDto>
{
    public async Task<StageDto> Handle(GetStageByIdQuery query, CancellationToken cancellationToken) =>
        (await db.Query<Stage>().FirstOrDefaultAsync(s => s.Id == query.Id, cancellationToken)
         ?? throw new NotFoundException(nameof(Stage), query.Id)).ToDto();
}

internal sealed class UpdateStageCommandValidator : AbstractValidator<UpdateStageCommand>
{
    public UpdateStageCommandValidator() => this.WhenSent(x => x.Total, r => r.GreaterThanOrEqualTo(0));
}

internal sealed class UpdateStageCommandHandler(IUnitOfWork unitOfWork) : ICommandHandler<UpdateStageCommand, StageDto>
{
    public async Task<StageDto> Handle(UpdateStageCommand command, CancellationToken cancellationToken)
    {
        var stage = await unitOfWork.GetRequiredAsync<Stage>(command.Id, cancellationToken);
        if (command.Total.HasValue) stage.SetTotal(command.Total.Value);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return stage.ToDto();
    }
}
