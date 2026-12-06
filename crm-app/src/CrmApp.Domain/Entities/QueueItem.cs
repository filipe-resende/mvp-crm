using CrmApp.Domain.Common;

namespace CrmApp.Domain.Entities;

/// <summary>Item da fila de trabalho do dia (tarefa, lead novo ou visita).</summary>
public sealed class QueueItem : Entity
{
    public string Kind { get; private set; } = string.Empty;
    public string? BrokerId { get; private set; }
    public string? LeadName { get; private set; }
    public string? Phone { get; private set; }
    public string? StageId { get; private set; }
    public DateOnly? DueDate { get; private set; }
    public DateTimeOffset? LastContactAt { get; private set; }
    public DateTimeOffset? CompletedAt { get; private set; }

    private QueueItem() { }

    public QueueItem(string id, string kind, string? brokerId, string? leadName, string? phone, string? stageId,
        DateOnly? dueDate, DateTimeOffset? lastContactAt, DateTimeOffset? completedAt) : base(id)
    {
        Kind = Guard.OneOf(kind, Catalogs.QueueItemKinds, nameof(Kind));
        BrokerId = brokerId;
        LeadName = leadName;
        Phone = phone;
        StageId = stageId;
        DueDate = dueDate;
        LastContactAt = lastContactAt;
        CompletedAt = completedAt;
    }

    public void SetCompletedAt(DateTimeOffset? completedAt) => CompletedAt = completedAt;
    public void RegisterContact(DateTimeOffset? at) => LastContactAt = at;
}

/// <summary>Contato registrado a partir de um item da fila.</summary>
public sealed class Interaction : Entity
{
    public string QueueItemId { get; private set; } = string.Empty;
    public string? BrokerId { get; private set; }
    public string Kind { get; private set; } = string.Empty;
    public DateTimeOffset CreatedAt { get; private set; }

    private Interaction() { }

    public Interaction(string id, string queueItemId, string? brokerId, string kind, DateTimeOffset createdAt) : base(id)
    {
        QueueItemId = Guard.Required(queueItemId, nameof(QueueItemId));
        BrokerId = brokerId;
        Kind = Guard.OneOf(kind, Catalogs.QueueItemKinds, nameof(Kind));
        CreatedAt = createdAt;
    }
}
