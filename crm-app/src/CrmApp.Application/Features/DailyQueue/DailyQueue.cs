using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.DailyQueue;

public sealed record QueueItemDto(string Id, string Kind, string? BrokerId, string? LeadName, string? Phone,
    string? StageId, DateOnly? DueDate, DateTimeOffset? LastContactAt, DateTimeOffset? CompletedAt);

public sealed record InteractionDto(string Id, string QueueItemId, string? BrokerId, string Kind, DateTimeOffset CreatedAt);

internal static class QueueMapping
{
    public static QueueItemDto ToDto(this QueueItem q) =>
        new(q.Id, q.Kind, q.BrokerId, q.LeadName, q.Phone, q.StageId, q.DueDate, q.LastContactAt, q.CompletedAt);

    public static InteractionDto ToDto(this Interaction i) => new(i.Id, i.QueueItemId, i.BrokerId, i.Kind, i.CreatedAt);
}

// ---------- Fila ----------

/// <summary>Fila de trabalho. <c>pending=true</c> traz só os itens não concluídos.</summary>
public sealed record GetQueueItemsQuery(string? BrokerId, string? Kind, bool? Pending) : IQuery<IReadOnlyList<QueueItemDto>>;

public sealed record GetQueueItemByIdQuery(string Id) : IQuery<QueueItemDto>;

public sealed record UpdateQueueItemCommand : ICommand<QueueItemDto>
{
    public string Id { get; init; } = string.Empty;
    public Optional<DateTimeOffset?> CompletedAt { get; init; }
    public Optional<DateTimeOffset?> LastContactAt { get; init; }
}

internal sealed class QueueQueryHandlers(IReadDbContext db, ICurrentAccess currentAccess) :
    IQueryHandler<GetQueueItemsQuery, IReadOnlyList<QueueItemDto>>,
    IQueryHandler<GetQueueItemByIdQuery, QueueItemDto>
{
    public async Task<IReadOnlyList<QueueItemDto>> Handle(GetQueueItemsQuery q, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var items = db.Query<QueueItem>();
        // Corretor: a fila da equipe dele (Performance do Dia mostra todos); agir só nos itens dele.
        if (access.IsBroker)
        {
            var team = db.TeamBrokerIds(access.TeamId);
            items = items.Where(i => i.BrokerId != null && team.Contains(i.BrokerId));
        }
        if (q.BrokerId is not null) items = items.Where(i => i.BrokerId == q.BrokerId);
        if (q.Kind is not null) items = items.Where(i => i.Kind == q.Kind);
        if (q.Pending is true) items = items.Where(i => i.CompletedAt == null);
        if (q.Pending is false) items = items.Where(i => i.CompletedAt != null);

        var rows = await items.OrderBy(i => i.DueDate).ThenBy(i => i.Id).ToListAsync(cancellationToken);
        return rows.Select(i => i.ToDto()).ToList();
    }

    public async Task<QueueItemDto> Handle(GetQueueItemByIdQuery q, CancellationToken cancellationToken) =>
        (await db.Query<QueueItem>().FirstOrDefaultAsync(i => i.Id == q.Id, cancellationToken)
         ?? throw new NotFoundException(nameof(QueueItem), q.Id)).ToDto();
}

internal sealed class UpdateQueueItemCommandHandler(IUnitOfWork unitOfWork, ICurrentAccess currentAccess)
    : ICommandHandler<UpdateQueueItemCommand, QueueItemDto>
{
    public async Task<QueueItemDto> Handle(UpdateQueueItemCommand c, CancellationToken cancellationToken)
    {
        var item = await unitOfWork.GetRequiredAsync<QueueItem>(c.Id, cancellationToken);
        QueueAccess.EnsureOwn(await currentAccess.GetAsync(cancellationToken), item);
        if (c.CompletedAt.HasValue) item.SetCompletedAt(c.CompletedAt.Value);
        if (c.LastContactAt.HasValue) item.RegisterContact(c.LastContactAt.Value);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return item.ToDto();
    }
}

// ---------- Interações ----------

public sealed record GetInteractionsQuery(string? QueueItemId, string? BrokerId) : IQuery<IReadOnlyList<InteractionDto>>;

/// <summary>Registra um contato. Também atualiza <c>lastContactAt</c> do item da fila, na mesma transação.</summary>
public sealed record CreateInteractionCommand(string QueueItemId, string? BrokerId, string Kind, DateTimeOffset? CreatedAt)
    : ICommand<InteractionDto>;

internal sealed class GetInteractionsQueryHandler(IReadDbContext db, ICurrentAccess currentAccess) : IQueryHandler<GetInteractionsQuery, IReadOnlyList<InteractionDto>>
{
    public async Task<IReadOnlyList<InteractionDto>> Handle(GetInteractionsQuery q, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var rows = db.Query<Interaction>();
        // Corretor: as interações da equipe dele.
        if (access.IsBroker)
        {
            var team = db.TeamBrokerIds(access.TeamId);
            rows = rows.Where(i => i.BrokerId != null && team.Contains(i.BrokerId));
        }
        if (q.QueueItemId is not null) rows = rows.Where(i => i.QueueItemId == q.QueueItemId);
        if (q.BrokerId is not null) rows = rows.Where(i => i.BrokerId == q.BrokerId);
        var list = await rows.OrderByDescending(i => i.CreatedAt).ToListAsync(cancellationToken);
        return list.Select(i => i.ToDto()).ToList();
    }
}

internal sealed class CreateInteractionCommandValidator : AbstractValidator<CreateInteractionCommand>
{
    public CreateInteractionCommandValidator()
    {
        RuleFor(x => x.QueueItemId).NotEmpty();
        RuleFor(x => x.Kind).In(Catalogs.QueueItemKinds);
    }
}

internal sealed class CreateInteractionCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock, ICurrentAccess currentAccess)
    : ICommandHandler<CreateInteractionCommand, InteractionDto>
{
    public async Task<InteractionDto> Handle(CreateInteractionCommand c, CancellationToken cancellationToken)
    {
        var item = await unitOfWork.GetRequiredAsync<QueueItem>(c.QueueItemId, cancellationToken);
        QueueAccess.EnsureOwn(await currentAccess.GetAsync(cancellationToken), item);
        await unitOfWork.EnsureReferenceAsync<Broker>(c.BrokerId, "brokerId", cancellationToken);

        var createdAt = c.CreatedAt ?? clock.GetLocalNow();
        var interaction = new Interaction(Entity.NewId(), item.Id, c.BrokerId, c.Kind, createdAt);
        unitOfWork.Repository<Interaction>().Add(interaction);
        item.RegisterContact(createdAt);

        await unitOfWork.SaveChangesAsync(cancellationToken);
        return interaction.ToDto();
    }
}

internal static class QueueAccess
{
    /// <summary>O corretor vê a fila da equipe, mas só conclui tarefas e registra contatos nos itens dele.</summary>
    public static void EnsureOwn(AccessContext access, QueueItem item)
    {
        if (access.IsBroker && item.BrokerId != access.BrokerId)
            throw new ForbiddenException("Você só pode atuar nos itens da sua fila.");
    }
}
