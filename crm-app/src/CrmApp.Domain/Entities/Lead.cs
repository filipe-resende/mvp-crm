using CrmApp.Domain.Common;

namespace CrmApp.Domain.Entities;

/// <summary>Dados editáveis de um lead (usados na criação e na atualização).</summary>
public sealed record LeadData(
    string StageId,
    string Name,
    string Temperature,
    string Awareness,
    string? TypologyId,
    string PrimaryPhone,
    string? SecondaryPhone,
    string? IncomeRangeId,
    string OriginId,
    string? SourcePageId,
    string? ReferredBy,
    string? BrokerId,
    string? Email,
    string? Region,
    string? Purpose,
    string? BudgetRange,
    string? DownPayment,
    string? Timeframe,
    string? PaymentMethod,
    string? Notes);

/// <summary>Lead ativo no pipeline.</summary>
public sealed class Lead : Entity
{
    public string StageId { get; private set; } = string.Empty;
    public string Name { get; private set; } = string.Empty;
    public string Temperature { get; private set; } = string.Empty;
    public string Awareness { get; private set; } = string.Empty;
    public string? TypologyId { get; private set; }
    public string PrimaryPhone { get; private set; } = string.Empty;
    public string? SecondaryPhone { get; private set; }
    public string? IncomeRangeId { get; private set; }
    public string OriginId { get; private set; } = string.Empty;
    public string? SourcePageId { get; private set; }
    public string? ReferredBy { get; private set; }
    public string? BrokerId { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }
    public string? Email { get; private set; }
    public string? Region { get; private set; }
    public string? Purpose { get; private set; }
    public string? BudgetRange { get; private set; }
    public string? DownPayment { get; private set; }
    public string? Timeframe { get; private set; }
    public string? PaymentMethod { get; private set; }
    public string? Notes { get; private set; }

    private Lead() { }

    public Lead(string id, LeadData data, DateTimeOffset createdAt) : base(id)
    {
        CreatedAt = createdAt;
        Update(data);
    }

    public LeadData ToData() => new(StageId, Name, Temperature, Awareness, TypologyId, PrimaryPhone, SecondaryPhone,
        IncomeRangeId, OriginId, SourcePageId, ReferredBy, BrokerId, Email, Region, Purpose, BudgetRange,
        DownPayment, Timeframe, PaymentMethod, Notes);

    public void Update(LeadData data)
    {
        StageId = Guard.Required(data.StageId, nameof(StageId));
        Name = Guard.Required(data.Name, nameof(Name));
        Temperature = Guard.OneOf(data.Temperature, Catalogs.Temperatures, nameof(Temperature));
        Awareness = Guard.OneOf(data.Awareness, Catalogs.Awareness, nameof(Awareness));
        TypologyId = data.TypologyId;
        PrimaryPhone = Guard.Required(data.PrimaryPhone, nameof(PrimaryPhone));
        SecondaryPhone = data.SecondaryPhone;
        IncomeRangeId = data.IncomeRangeId;
        OriginId = Guard.Required(data.OriginId, nameof(OriginId));
        SourcePageId = data.SourcePageId;
        ReferredBy = data.ReferredBy;
        BrokerId = data.BrokerId;
        Email = data.Email?.Trim().ToLowerInvariant();
        Region = data.Region;
        Purpose = Guard.OneOfOrNull(data.Purpose, Catalogs.LeadPurposes, nameof(Purpose));
        BudgetRange = data.BudgetRange;
        DownPayment = data.DownPayment;
        Timeframe = Guard.OneOfOrNull(data.Timeframe, Catalogs.LeadTimeframes, nameof(Timeframe));
        PaymentMethod = Guard.OneOfOrNull(data.PaymentMethod, Catalogs.PaymentMethods, nameof(PaymentMethod));
        Notes = data.Notes;
    }
}
