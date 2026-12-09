using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.Agenda;

public sealed record StandDto(string Id, string Name);

/// <summary>Agendamento com o nome e o telefone do lead vinculado (para a grade e a lista da agenda).</summary>
public sealed record AppointmentDto(string Id, string Title, string Kind, string Status, string StandId, string LeadId,
    string LeadName, string LeadPhone, string? BrokerId, DateTimeOffset ScheduledAt, int DurationMinutes, string? Notes,
    IReadOnlyList<int> AlertMinutes, DateTimeOffset CreatedAt);

internal static class AgendaMapping
{
    public static AppointmentDto ToDto(this Appointment a, Lead lead) =>
        new(a.Id, a.Title, a.Kind, a.Status, a.StandId, a.LeadId, lead.Name, lead.PrimaryPhone, a.BrokerId,
            a.ScheduledAt, a.DurationMinutes, a.Notes, a.AlertMinutes, a.CreatedAt);

    /// <summary>Converte um intervalo de dias (horário de Brasília, inclusivo) em instantes [início, fim).</summary>
    public static (DateTimeOffset? Start, DateTimeOffset? End) ToRange(DateOnly? from, DateOnly? to) =>
        (from is { } f ? new DateTimeOffset(f.ToDateTime(TimeOnly.MinValue), Appointment.BusinessOffset) : null,
         to is { } t ? new DateTimeOffset(t.AddDays(1).ToDateTime(TimeOnly.MinValue), Appointment.BusinessOffset) : null);
}

// ---------- Stands ----------

public sealed record GetStandsQuery : IQuery<IReadOnlyList<StandDto>>;

internal sealed class GetStandsQueryHandler(IReadDbContext db) : IQueryHandler<GetStandsQuery, IReadOnlyList<StandDto>>
{
    public async Task<IReadOnlyList<StandDto>> Handle(GetStandsQuery query, CancellationToken cancellationToken) =>
        await db.Query<Stand>().OrderBy(s => s.Name).Select(s => new StandDto(s.Id, s.Name)).ToListAsync(cancellationToken);
}

// ---------- Agendamentos: consultas ----------

/// <summary>
/// Agendamentos entre <c>from</c> e <c>to</c> (dias inclusivos, horário de Brasília), em ordem cronológica.
/// <c>pending=true</c> traz só os ainda em aberto (agendada ou confirmada); <c>pending=false</c>, os encerrados.
/// </summary>
public sealed record GetAppointmentsQuery(DateOnly? From, DateOnly? To, string? BrokerId, string? StandId, string? LeadId,
    string? Status, string? Kind = null, bool? Pending = null) : IQuery<IReadOnlyList<AppointmentDto>>;

public sealed record GetAppointmentByIdQuery(string Id) : IQuery<AppointmentDto>;

internal sealed class AppointmentQueryHandlers(IReadDbContext db, ICurrentAccess currentAccess) :
    IQueryHandler<GetAppointmentsQuery, IReadOnlyList<AppointmentDto>>,
    IQueryHandler<GetAppointmentByIdQuery, AppointmentDto>
{
    public async Task<IReadOnlyList<AppointmentDto>> Handle(GetAppointmentsQuery q, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var appointments = db.Query<Appointment>();
        // Corretor vê só a própria agenda.
        if (access.IsBroker) appointments = appointments.Where(a => a.BrokerId != null && a.BrokerId == access.BrokerId);
        var (start, end) = AgendaMapping.ToRange(q.From, q.To);
        if (start is { } s) appointments = appointments.Where(a => a.ScheduledAt >= s);
        if (end is { } e) appointments = appointments.Where(a => a.ScheduledAt < e);
        if (q.BrokerId is not null) appointments = appointments.Where(a => a.BrokerId == q.BrokerId);
        if (q.StandId is not null) appointments = appointments.Where(a => a.StandId == q.StandId);
        if (q.LeadId is not null) appointments = appointments.Where(a => a.LeadId == q.LeadId);
        if (q.Status is not null) appointments = appointments.Where(a => a.Status == q.Status);
        if (q.Kind is not null) appointments = appointments.Where(a => a.Kind == q.Kind);
        if (q.Pending is true) appointments = appointments.Where(a => a.Status == "agendada" || a.Status == "confirmada");
        if (q.Pending is false) appointments = appointments.Where(a => a.Status != "agendada" && a.Status != "confirmada");

        var rows = await appointments
            .Join(db.Query<Lead>(), a => a.LeadId, l => l.Id, (a, l) => new { Appointment = a, Lead = l })
            .OrderBy(x => x.Appointment.ScheduledAt).ThenBy(x => x.Appointment.Id)
            .ToListAsync(cancellationToken);
        return rows.Select(x => x.Appointment.ToDto(x.Lead)).ToList();
    }

    public async Task<AppointmentDto> Handle(GetAppointmentByIdQuery q, CancellationToken cancellationToken)
    {
        var row = await db.Query<Appointment>().Where(a => a.Id == q.Id)
                      .Join(db.Query<Lead>(), a => a.LeadId, l => l.Id, (a, l) => new { Appointment = a, Lead = l })
                      .FirstOrDefaultAsync(cancellationToken)
                  ?? throw new NotFoundException(nameof(Appointment), q.Id);
        AgendaRules.EnsureOwnedByBroker(await currentAccess.GetAsync(cancellationToken), row.Appointment);
        return row.Appointment.ToDto(row.Lead);
    }
}

// ---------- Agendamentos: comandos ----------

/// <summary>
/// Cria um agendamento. Sem <c>brokerId</c>, usa o corretor do lead. Status inicial: <c>agendada</c>.
/// Sem <c>alertMinutes</c>, liga todos os alertas (60, 30, 5 e 0 min).
/// </summary>
public sealed record CreateAppointmentCommand(string Title, string Kind, string StandId, string LeadId, string? BrokerId,
    DateTimeOffset ScheduledAt, int? DurationMinutes, string? Notes, IReadOnlyList<int>? AlertMinutes, string? Status)
    : ICommand<AppointmentDto>;

/// <summary>PATCH parcial: reagendar, trocar stand/corretor/lead, editar dados ou mudar o status.</summary>
public sealed record UpdateAppointmentCommand : ICommand<AppointmentDto>
{
    public string Id { get; init; } = string.Empty;
    public Optional<string> Title { get; init; }
    public Optional<string> Kind { get; init; }
    public Optional<string> Status { get; init; }
    public Optional<string> StandId { get; init; }
    public Optional<string> LeadId { get; init; }
    public Optional<string?> BrokerId { get; init; }
    public Optional<DateTimeOffset> ScheduledAt { get; init; }
    public Optional<int> DurationMinutes { get; init; }
    public Optional<string?> Notes { get; init; }
    public Optional<IReadOnlyList<int>> AlertMinutes { get; init; }
}

public sealed record DeleteAppointmentCommand(string Id) : ICommand;

internal sealed class CreateAppointmentCommandValidator : AbstractValidator<CreateAppointmentCommand>
{
    public CreateAppointmentCommandValidator()
    {
        RuleFor(x => x.Title).NotEmpty().MaximumLength(200);
        RuleFor(x => x.Kind).In(Catalogs.AppointmentKinds);
        RuleFor(x => x.StandId).NotEmpty();
        RuleFor(x => x.LeadId).NotEmpty().WithMessage("Todo agendamento requer um lead vinculado.");
        RuleFor(x => x.Status).InOrNull(Catalogs.AppointmentStatuses);
        RuleFor(x => x.DurationMinutes)
            .InclusiveBetween(Appointment.MinDurationMinutes, Appointment.MaxDurationMinutes)
            .When(x => x.DurationMinutes.HasValue);
        RuleFor(x => x.Notes).MaximumLength(2000);
    }
}

internal sealed class UpdateAppointmentCommandValidator : AbstractValidator<UpdateAppointmentCommand>
{
    public UpdateAppointmentCommandValidator()
    {
        this.WhenSent(x => x.Title, r => r.NotEmpty().MaximumLength(200));
        this.WhenSent(x => x.Kind, r => r.In(Catalogs.AppointmentKinds));
        this.WhenSent(x => x.Status, r => r.In(Catalogs.AppointmentStatuses));
        this.WhenSent(x => x.StandId, r => r.NotEmpty());
        this.WhenSent(x => x.LeadId, r => r.NotEmpty());
        this.WhenSent(x => x.DurationMinutes,
            r => r.InclusiveBetween(Appointment.MinDurationMinutes, Appointment.MaxDurationMinutes));
        this.WhenSent(x => x.Notes, r => r.MaximumLength(2000));
        this.WhenSent(x => x.AlertMinutes, r => r.NotNull());
    }
}

internal sealed class CreateAppointmentCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock,
    ICurrentAccess currentAccess) : ICommandHandler<CreateAppointmentCommand, AppointmentDto>
{
    public async Task<AppointmentDto> Handle(CreateAppointmentCommand c, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var lead = await AgendaRules.GetLeadAsync(unitOfWork, c.LeadId, cancellationToken);
        await unitOfWork.EnsureReferenceAsync<Stand>(c.StandId, "standId", cancellationToken);
        // Corretor agenda só leads dele, sempre na própria agenda.
        AgendaRules.EnsureBrokerLead(access, lead);
        var brokerId = access.IsBroker ? access.BrokerId : c.BrokerId ?? lead.BrokerId;
        await unitOfWork.EnsureReferenceAsync<Broker>(brokerId, "brokerId", cancellationToken);

        var appointment = new Appointment(Entity.NewId(),
            new AppointmentData(c.Title, c.Kind, c.StandId, lead.Id, brokerId, c.ScheduledAt,
                c.DurationMinutes ?? Appointment.DefaultDurationMinutes, c.Notes,
                c.AlertMinutes ?? [.. Catalogs.AppointmentAlertMinutes]),
            c.Status ?? "agendada", clock.GetLocalNow());
        await AgendaRules.EnsureBrokerIsFreeAsync(unitOfWork, appointment, cancellationToken);

        unitOfWork.Repository<Appointment>().Add(appointment);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return appointment.ToDto(lead);
    }
}

internal sealed class UpdateAppointmentCommandHandler(IUnitOfWork unitOfWork, ICurrentAccess currentAccess)
    : ICommandHandler<UpdateAppointmentCommand, AppointmentDto>
{
    public async Task<AppointmentDto> Handle(UpdateAppointmentCommand c, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var appointment = await unitOfWork.GetRequiredAsync<Appointment>(c.Id, cancellationToken);
        AgendaRules.EnsureOwnedByBroker(access, appointment);
        if (access.IsBroker && c.BrokerId.HasValue && c.BrokerId.Value != access.BrokerId)
            throw new ForbiddenException("O corretor não pode passar o compromisso para outro corretor.");
        var current = appointment.ToData();
        var data = new AppointmentData(
            c.Title.Or(current.Title), c.Kind.Or(current.Kind), c.StandId.Or(current.StandId),
            c.LeadId.Or(current.LeadId), c.BrokerId.Or(current.BrokerId), c.ScheduledAt.Or(current.ScheduledAt),
            c.DurationMinutes.Or(current.DurationMinutes), c.Notes.Or(current.Notes),
            c.AlertMinutes.HasValue ? c.AlertMinutes.Value : current.AlertMinutes);

        var lead = await AgendaRules.GetLeadAsync(unitOfWork, data.LeadId, cancellationToken);
        if (c.LeadId.HasValue) AgendaRules.EnsureBrokerLead(access, lead);
        if (c.StandId.HasValue) await unitOfWork.EnsureReferenceAsync<Stand>(data.StandId, "standId", cancellationToken);
        if (c.BrokerId.HasValue) await unitOfWork.EnsureReferenceAsync<Broker>(data.BrokerId, "brokerId", cancellationToken);

        appointment.Update(data);
        if (c.Status.HasValue) appointment.SetStatus(c.Status.Value);
        await AgendaRules.EnsureBrokerIsFreeAsync(unitOfWork, appointment, cancellationToken);

        await unitOfWork.SaveChangesAsync(cancellationToken);
        return appointment.ToDto(lead);
    }
}

internal sealed class DeleteAppointmentCommandHandler(IUnitOfWork unitOfWork, ICurrentAccess currentAccess)
    : ICommandHandler<DeleteAppointmentCommand, Unit>
{
    public async Task<Unit> Handle(DeleteAppointmentCommand c, CancellationToken cancellationToken)
    {
        var appointment = await unitOfWork.GetRequiredAsync<Appointment>(c.Id, cancellationToken);
        AgendaRules.EnsureOwnedByBroker(await currentAccess.GetAsync(cancellationToken), appointment);
        unitOfWork.Repository<Appointment>().Remove(appointment);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}

internal static class AgendaRules
{
    /// <summary>Compromisso de outro corretor responde 404 ao corretor, como se não existisse.</summary>
    public static void EnsureOwnedByBroker(AccessContext access, Appointment appointment)
    {
        if (access.IsBroker && appointment.BrokerId != access.BrokerId)
            throw new NotFoundException(nameof(Appointment), appointment.Id);
    }

    /// <summary>O corretor só agenda leads dele (400, como lead inexistente).</summary>
    public static void EnsureBrokerLead(AccessContext access, Lead lead)
    {
        if (access.IsBroker && lead.BrokerId != access.BrokerId)
            throw new DomainException($"leadId '{lead.Id}' não é um lead seu.");
    }

    /// <summary>O lead é obrigatório: falha com 400 (e não 404) quando o id informado não existe.</summary>
    public static async Task<Lead> GetLeadAsync(IUnitOfWork uow, string leadId, CancellationToken ct)
    {
        await uow.EnsureReferenceAsync<Lead>(leadId, "leadId", ct);
        return (await uow.Repository<Lead>().GetByIdAsync(leadId, ct))!;
    }

    /// <summary>Um corretor não pode ter dois compromissos ativos no mesmo horário (409).</summary>
    public static async Task EnsureBrokerIsFreeAsync(IUnitOfWork uow, Appointment appointment, CancellationToken ct)
    {
        if (appointment.BrokerId is not { } brokerId || !appointment.BlocksSchedule) return;

        // Filtra no banco pela janela máxima de duração e confere a sobreposição exata em memória.
        var windowStart = appointment.ScheduledAt.AddMinutes(-Appointment.MaxDurationMinutes);
        var windowEnd = appointment.EndsAt;
        var candidates = await uow.Repository<Appointment>().ListAsync(a =>
            a.BrokerId == brokerId && a.Id != appointment.Id && a.Status != "cancelada" &&
            a.ScheduledAt > windowStart && a.ScheduledAt < windowEnd, ct);

        var clash = candidates.FirstOrDefault(a => a.Overlaps(appointment.ScheduledAt, appointment.EndsAt));
        if (clash is not null)
            throw new ConflictException(
                $"O corretor já tem o compromisso '{clash.Title}' às {clash.ScheduledAt:dd/MM HH\\:mm} nesse horário.");
    }
}
