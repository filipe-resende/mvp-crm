using CrmApp.Domain.Common;

namespace CrmApp.Domain.Entities;

/// <summary>Stand de vendas onde acontecem visitas e atendimentos.</summary>
public sealed class Stand : Entity
{
    public string Name { get; private set; } = string.Empty;

    private Stand() { }
    public Stand(string id, string name) : base(id) => Name = Guard.Required(name, nameof(Name));
}

/// <summary>Dados editáveis de um agendamento (usados na criação e na atualização).</summary>
public sealed record AppointmentData(
    string Title,
    string Kind,
    string StandId,
    string LeadId,
    string? BrokerId,
    DateTimeOffset ScheduledAt,
    int DurationMinutes,
    string? Notes,
    IReadOnlyCollection<int> AlertMinutes);

/// <summary>Compromisso da agenda comercial (visita, proposta, atendimento ou retorno) em um stand.</summary>
public sealed class Appointment : Entity
{
    /// <summary>Fuso de Brasília (UTC-03:00, sem horário de verão), o mesmo usado pelo crm-web.</summary>
    public static readonly TimeSpan BusinessOffset = TimeSpan.FromHours(-3);

    /// <summary>Janela da agenda: o início deve ficar entre 07:00 e 22:00.</summary>
    public static readonly TimeOnly OpensAt = new(7, 0);
    public static readonly TimeOnly LastStartAt = new(22, 0);

    public const int MinDurationMinutes = 15;
    public const int MaxDurationMinutes = 240;
    public const int DefaultDurationMinutes = 60;

    public string Title { get; private set; } = string.Empty;
    public string Kind { get; private set; } = string.Empty;
    public string Status { get; private set; } = string.Empty;
    public string StandId { get; private set; } = string.Empty;
    public string LeadId { get; private set; } = string.Empty;
    public string? BrokerId { get; private set; }
    public DateTimeOffset ScheduledAt { get; private set; }
    public int DurationMinutes { get; private set; }
    public string? Notes { get; private set; }
    public List<int> AlertMinutes { get; private set; } = [];
    public DateTimeOffset CreatedAt { get; private set; }

    private Appointment() { }

    public Appointment(string id, AppointmentData data, string status, DateTimeOffset createdAt) : base(id)
    {
        CreatedAt = createdAt;
        Update(data);
        SetStatus(status);
    }

    public DateTimeOffset EndsAt => ScheduledAt.AddMinutes(DurationMinutes);

    /// <summary>Agendamentos cancelados não ocupam horário na agenda.</summary>
    public bool BlocksSchedule => Status != "cancelada";

    public AppointmentData ToData() =>
        new(Title, Kind, StandId, LeadId, BrokerId, ScheduledAt, DurationMinutes, Notes, AlertMinutes);

    public void Update(AppointmentData data)
    {
        Title = Guard.Required(data.Title, nameof(Title));
        Kind = Guard.OneOf(data.Kind, Catalogs.AppointmentKinds, nameof(Kind));
        StandId = Guard.Required(data.StandId, nameof(StandId));
        LeadId = Guard.Required(data.LeadId, nameof(LeadId));
        BrokerId = data.BrokerId;
        ScheduledAt = EnsureWithinOpeningHours(data.ScheduledAt.ToOffset(BusinessOffset));
        DurationMinutes = data.DurationMinutes is >= MinDurationMinutes and <= MaxDurationMinutes
            ? data.DurationMinutes
            : throw new DomainException(
                $"A duração deve ficar entre {MinDurationMinutes} e {MaxDurationMinutes} minutos.");
        Notes = string.IsNullOrWhiteSpace(data.Notes) ? null : data.Notes.Trim();
        AlertMinutes = NormalizeAlerts(data.AlertMinutes);
    }

    public void SetStatus(string status) => Status = Guard.OneOf(status, Catalogs.AppointmentStatuses, nameof(Status));

    public bool Overlaps(DateTimeOffset start, DateTimeOffset end) => ScheduledAt < end && start < EndsAt;

    private static DateTimeOffset EnsureWithinOpeningHours(DateTimeOffset scheduledAt)
    {
        var time = TimeOnly.FromTimeSpan(scheduledAt.TimeOfDay);
        if (time < OpensAt || time > LastStartAt)
            throw new DomainException($"O horário deve ficar entre {OpensAt:HH\\:mm} e {LastStartAt:HH\\:mm}.");
        return scheduledAt;
    }

    private static List<int> NormalizeAlerts(IReadOnlyCollection<int> alerts)
    {
        foreach (var minutes in alerts)
        {
            if (!Catalogs.AppointmentAlertMinutes.Contains(minutes))
                throw new DomainException(
                    $"Alerta de {minutes} min inválido. Permitidos: {string.Join(", ", Catalogs.AppointmentAlertMinutes)}.");
        }
        return alerts.Distinct().OrderDescending().ToList();
    }
}
