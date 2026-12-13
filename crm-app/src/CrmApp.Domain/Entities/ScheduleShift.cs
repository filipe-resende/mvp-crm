using CrmApp.Domain.Common;

namespace CrmApp.Domain.Entities;

/// <summary>
/// Turno de escala de um corretor (ação externa, Blip, reunião mensal, espontâneo ou outros) num dia, com horário de início e
/// fim no horário de Brasília. Aparece na grade da Agenda.
/// </summary>
public sealed class ScheduleShift : Entity
{
    public const int MaxDescriptionLength = 500;

    public string BrokerId { get; private set; } = string.Empty;
    public string Kind { get; private set; } = string.Empty;
    public string? Description { get; private set; }
    public DateOnly Date { get; private set; }
    public TimeOnly StartsAt { get; private set; }
    public TimeOnly EndsAt { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }

    private ScheduleShift() { }

    public ScheduleShift(string id, string brokerId, string kind, string? description, DateOnly date, TimeOnly startsAt,
        TimeOnly endsAt, DateTimeOffset createdAt) : base(id)
    {
        BrokerId = Guard.Required(brokerId, nameof(BrokerId));
        Kind = Guard.OneOf(kind, Catalogs.ScheduleShiftKinds, nameof(Kind));
        Description = string.IsNullOrWhiteSpace(description) ? null : description.Trim();
        if (Description?.Length > MaxDescriptionLength)
            throw new DomainException($"A descrição do turno deve ter até {MaxDescriptionLength} caracteres.");
        if (endsAt <= startsAt) throw new DomainException("A hora de fim do turno deve ser depois da hora de início.");
        Date = date;
        StartsAt = startsAt;
        EndsAt = endsAt;
        CreatedAt = createdAt;
    }

    /// <summary>Outro turno do mesmo dia que se sobrepõe a este.</summary>
    public bool Overlaps(ScheduleShift other) =>
        other.Date == Date && other.StartsAt < EndsAt && StartsAt < other.EndsAt;
}
