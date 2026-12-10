using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Application.Features.LeadDistribution;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.Agenda;

/// <summary>Turno de escala (horários em "HH:mm", Brasília).</summary>
public sealed record ScheduleShiftDto(string Id, string BrokerId, string Kind, string? Description, DateOnly Date,
    TimeOnly StartsAt, TimeOnly EndsAt, DateTimeOffset CreatedAt);

internal static class ScheduleShiftMapping
{
    public static ScheduleShiftDto ToDto(this ScheduleShift s) =>
        new(s.Id, s.BrokerId, s.Kind, s.Description, s.Date, s.StartsAt, s.EndsAt, s.CreatedAt);
}

/// <summary>
/// Turnos de escala entre <c>From</c> e <c>To</c> (dias inclusivos). Corretor vê só os dele; gerente, os da equipe;
/// quem vê todas as equipes, todos.
/// </summary>
public sealed record GetScheduleShiftsQuery(DateOnly? From, DateOnly? To, string? BrokerId)
    : IQuery<IReadOnlyList<ScheduleShiftDto>>;

internal sealed class GetScheduleShiftsQueryHandler(IReadDbContext db, ICurrentAccess currentAccess)
    : IQueryHandler<GetScheduleShiftsQuery, IReadOnlyList<ScheduleShiftDto>>
{
    public async Task<IReadOnlyList<ScheduleShiftDto>> Handle(GetScheduleShiftsQuery q, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var shifts = db.Query<ScheduleShift>();
        if (access.IsBroker) shifts = shifts.Where(s => s.BrokerId == access.BrokerId);
        else if (!access.SeesAllTeams)
        {
            var teamBrokers = db.TeamBrokerIds(access.TeamId);
            shifts = shifts.Where(s => teamBrokers.Contains(s.BrokerId));
        }
        if (q.From is { } from) shifts = shifts.Where(s => s.Date >= from);
        if (q.To is { } to) shifts = shifts.Where(s => s.Date <= to);
        if (q.BrokerId is not null) shifts = shifts.Where(s => s.BrokerId == q.BrokerId);

        var rows = await shifts.OrderBy(s => s.Date).ThenBy(s => s.StartsAt).ThenBy(s => s.Id).ToListAsync(cancellationToken);
        return rows.Select(s => s.ToDto()).ToList();
    }
}

/// <summary>
/// Adiciona um turno de escala (gerência). O gerente escala só corretores da equipe dele. O mesmo corretor não pode
/// ter dois turnos sobrepostos no dia (409).
/// </summary>
public sealed record CreateScheduleShiftCommand(string BrokerId, string Kind, string? Description, DateOnly Date,
    TimeOnly StartsAt, TimeOnly EndsAt) : ICommand<ScheduleShiftDto>;

internal sealed class CreateScheduleShiftCommandValidator : AbstractValidator<CreateScheduleShiftCommand>
{
    public CreateScheduleShiftCommandValidator()
    {
        RuleFor(x => x.BrokerId).NotEmpty().WithMessage("Escolha o corretor escalado.");
        RuleFor(x => x.Kind).In(Catalogs.ScheduleShiftKinds);
        RuleFor(x => x.Description).MaximumLength(ScheduleShift.MaxDescriptionLength);
        RuleFor(x => x.EndsAt).GreaterThan(x => x.StartsAt)
            .WithMessage("A hora de fim do turno deve ser depois da hora de início.");
    }
}

internal sealed class CreateScheduleShiftCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock,
    ICurrentAccess currentAccess) : ICommandHandler<CreateScheduleShiftCommand, ScheduleShiftDto>
{
    public async Task<ScheduleShiftDto> Handle(CreateScheduleShiftCommand c, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        access.EnsureManagement();
        await unitOfWork.EnsureReferenceAsync<Broker>(c.BrokerId, "brokerId", cancellationToken);
        await ScheduleShiftRules.EnsureTeamBrokerAsync(unitOfWork, access, c.BrokerId, cancellationToken);

        var shift = new ScheduleShift(Entity.NewId(), c.BrokerId, c.Kind, c.Description, c.Date, c.StartsAt, c.EndsAt,
            clock.GetLocalNow());
        var sameDay = await unitOfWork.Repository<ScheduleShift>()
            .ListAsync(s => s.BrokerId == c.BrokerId && s.Date == c.Date, cancellationToken);
        if (sameDay.FirstOrDefault(shift.Overlaps) is { } clash)
            throw new ConflictException(
                $"O corretor já está escalado das {clash.StartsAt:HH\\:mm} às {clash.EndsAt:HH\\:mm} nesse dia.");

        unitOfWork.Repository<ScheduleShift>().Add(shift);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return shift.ToDto();
    }
}

/// <summary>Remove um turno de escala (gerência; o gerente, só os da equipe dele).</summary>
public sealed record DeleteScheduleShiftCommand(string Id) : ICommand;

internal sealed class DeleteScheduleShiftCommandHandler(IUnitOfWork unitOfWork, ICurrentAccess currentAccess)
    : ICommandHandler<DeleteScheduleShiftCommand, Unit>
{
    public async Task<Unit> Handle(DeleteScheduleShiftCommand c, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        access.EnsureManagement();
        var shift = await unitOfWork.GetRequiredAsync<ScheduleShift>(c.Id, cancellationToken);
        await ScheduleShiftRules.EnsureTeamBrokerAsync(unitOfWork, access, shift.BrokerId, cancellationToken);
        unitOfWork.Repository<ScheduleShift>().Remove(shift);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}

internal static class ScheduleShiftRules
{
    /// <summary>Gerente só mexe na escala dos corretores da equipe dele (403).</summary>
    public static async Task EnsureTeamBrokerAsync(IUnitOfWork uow, AccessContext access, string brokerId,
        CancellationToken ct)
    {
        if (access.SeesAllTeams) return;
        var teams = await LeadDistributionRules.BrokerTeamsAsync(uow, [brokerId], ct);
        access.EnsureTeam(teams.GetValueOrDefault(brokerId));
    }
}
