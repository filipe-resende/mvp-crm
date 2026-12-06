using CrmApp.Domain.Common;

namespace CrmApp.Domain.Entities;

/// <summary>Base histórica de leads com os marcos do funil (usada em relatórios e no painel do gerente).</summary>
public sealed class LeadHistoryEntry : Entity
{
    public string Name { get; private set; } = string.Empty;
    public string Phone { get; private set; } = string.Empty;
    public string BrokerId { get; private set; } = string.Empty;
    public string OriginId { get; private set; } = string.Empty;
    public string Temperature { get; private set; } = string.Empty;
    public string Awareness { get; private set; } = string.Empty;
    public string StageId { get; private set; } = string.Empty;
    public DateTimeOffset CreatedAt { get; private set; }
    public DateTimeOffset? FirstContactAt { get; private set; }
    public DateTimeOffset? LastContactAt { get; private set; }
    public DateTimeOffset? ScheduledAt { get; private set; }
    public DateTimeOffset? VisitScheduledFor { get; private set; }
    public DateTimeOffset? VisitedAt { get; private set; }
    public DateTimeOffset? NegotiationAt { get; private set; }
    public DateTimeOffset? ClosedAt { get; private set; }
    public decimal? SaleValue { get; private set; }
    public string? Region { get; private set; }
    public bool Redistributed { get; private set; }

    private LeadHistoryEntry() { }

    public LeadHistoryEntry(string id, string name, string phone, string brokerId, string originId,
        string temperature, string awareness, string stageId, DateTimeOffset createdAt,
        DateTimeOffset? firstContactAt, DateTimeOffset? lastContactAt, DateTimeOffset? scheduledAt,
        DateTimeOffset? visitScheduledFor, DateTimeOffset? visitedAt, DateTimeOffset? negotiationAt,
        DateTimeOffset? closedAt, decimal? saleValue, string? region, bool redistributed) : base(id)
    {
        Name = Guard.Required(name, nameof(Name));
        Phone = Guard.Required(phone, nameof(Phone));
        BrokerId = Guard.Required(brokerId, nameof(BrokerId));
        OriginId = Guard.Required(originId, nameof(OriginId));
        Temperature = Guard.OneOf(temperature, Catalogs.Temperatures, nameof(Temperature));
        Awareness = Guard.OneOf(awareness, Catalogs.Awareness, nameof(Awareness));
        StageId = Guard.Required(stageId, nameof(StageId));
        CreatedAt = createdAt;
        FirstContactAt = firstContactAt;
        LastContactAt = lastContactAt;
        ScheduledAt = scheduledAt;
        VisitScheduledFor = visitScheduledFor;
        VisitedAt = visitedAt;
        NegotiationAt = negotiationAt;
        ClosedAt = closedAt;
        SaleValue = saleValue;
        Region = region;
        Redistributed = redistributed;
    }
}
