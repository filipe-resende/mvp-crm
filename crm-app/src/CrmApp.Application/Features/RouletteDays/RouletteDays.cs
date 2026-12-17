using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.RouletteDays;

public sealed record RouletteDayDto(string Id, DateOnly Date, IReadOnlyList<string> BrokerIds, int NextIndex,
    int DistributedCount, DateTimeOffset UpdatedAt, bool IsActive, string? ManagerId);

internal static class RouletteMapping
{
    public static RouletteDayDto ToDto(this RouletteDay r) =>
        new(r.Id, r.Date, r.BrokerIds, r.NextIndex, r.DistributedCount, r.UpdatedAt, r.IsActive, r.ManagerId);
}

/// <summary>
/// Roletas da equipe do usuário. Quem vê todas as equipes recebe a Roleta Geral (sem equipe) ou, com <c>ManagerId</c>,
/// a roleta daquela equipe.
/// </summary>
public sealed record GetRouletteDaysQuery(DateOnly? Date, string? ManagerId = null) : IQuery<IReadOnlyList<RouletteDayDto>>;

public sealed record GetRouletteDayByIdQuery(string Id) : IQuery<RouletteDayDto>;

public sealed record CreateRouletteDayCommand(DateOnly Date, IReadOnlyList<string> BrokerIds, int? NextIndex,
    int? DistributedCount, DateTimeOffset? UpdatedAt, bool? IsActive = null, string? ManagerId = null)
    : ICommand<RouletteDayDto>;

public sealed record UpdateRouletteDayCommand : ICommand<RouletteDayDto>
{
    public string Id { get; init; } = string.Empty;
    public Optional<IReadOnlyList<string>> BrokerIds { get; init; }
    public Optional<int> NextIndex { get; init; }
    public Optional<int> DistributedCount { get; init; }
    public Optional<DateTimeOffset> UpdatedAt { get; init; }
    public Optional<bool> IsActive { get; init; }
}

internal sealed class RouletteQueryHandlers(IReadDbContext db, ICurrentAccess currentAccess) :
    IQueryHandler<GetRouletteDaysQuery, IReadOnlyList<RouletteDayDto>>,
    IQueryHandler<GetRouletteDayByIdQuery, RouletteDayDto>
{
    public async Task<IReadOnlyList<RouletteDayDto>> Handle(GetRouletteDaysQuery q, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var days = db.Query<RouletteDay>();
        var team = access.ResolveTeam(q.ManagerId);
        days = days.Where(d => d.ManagerId == team);
        if (q.Date is { } date) days = days.Where(d => d.Date == date);
        return (await days.OrderByDescending(d => d.Date).ToListAsync(cancellationToken)).Select(d => d.ToDto()).ToList();
    }

    public async Task<RouletteDayDto> Handle(GetRouletteDayByIdQuery q, CancellationToken cancellationToken)
    {
        var day = await db.Query<RouletteDay>().FirstOrDefaultAsync(d => d.Id == q.Id, cancellationToken)
                  ?? throw new NotFoundException(nameof(RouletteDay), q.Id);
        (await currentAccess.GetAsync(cancellationToken)).EnsureTeam(day.ManagerId);
        return day.ToDto();
    }
}

internal sealed class CreateRouletteDayCommandValidator : AbstractValidator<CreateRouletteDayCommand>
{
    public CreateRouletteDayCommandValidator()
    {
        RuleFor(x => x.BrokerIds).NotNull();
        RuleFor(x => x.NextIndex).GreaterThanOrEqualTo(0).When(x => x.NextIndex.HasValue);
        RuleFor(x => x.DistributedCount).GreaterThanOrEqualTo(0).When(x => x.DistributedCount.HasValue);
    }
}

internal sealed class CreateRouletteDayCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock, ICurrentAccess currentAccess)
    : ICommandHandler<CreateRouletteDayCommand, RouletteDayDto>
{
    public async Task<RouletteDayDto> Handle(CreateRouletteDayCommand c, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        access.EnsureManagement();
        // Gerente regional, diretor e superadmin montam a Roleta Geral (sem equipe), só com gerentes: o gerente recebe o
        // lead e repassa para um corretor da equipe dele.
        var team = access.SeesAllTeams ? access.ResolveTeam(c.ManagerId) : access.RequireTeam(c.ManagerId);
        if (await unitOfWork.Repository<RouletteDay>().AnyAsync(d => d.Date == c.Date && d.ManagerId == team, cancellationToken))
            throw new ConflictException(team is null
                ? $"Já existe uma Roleta Geral para {c.Date:yyyy-MM-dd}."
                : $"Já existe uma roleta desta equipe para {c.Date:yyyy-MM-dd}.");
        await RouletteRules.EnsureBrokersAsync(unitOfWork, team, c.BrokerIds, cancellationToken);

        var day = new RouletteDay(Entity.NewId(), c.Date, c.BrokerIds, c.NextIndex ?? 0, c.DistributedCount ?? 0,
            c.UpdatedAt ?? clock.GetLocalNow(), c.IsActive ?? true, team);
        unitOfWork.Repository<RouletteDay>().Add(day);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return day.ToDto();
    }
}

internal sealed class UpdateRouletteDayCommandValidator : AbstractValidator<UpdateRouletteDayCommand>
{
    public UpdateRouletteDayCommandValidator()
    {
        this.WhenSent(x => x.BrokerIds, r => r.NotNull());
        this.WhenSent(x => x.NextIndex, r => r.GreaterThanOrEqualTo(0));
        this.WhenSent(x => x.DistributedCount, r => r.GreaterThanOrEqualTo(0));
    }
}

internal sealed class UpdateRouletteDayCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock, ICurrentAccess currentAccess)
    : ICommandHandler<UpdateRouletteDayCommand, RouletteDayDto>
{
    public async Task<RouletteDayDto> Handle(UpdateRouletteDayCommand c, CancellationToken cancellationToken)
    {
        var day = await unitOfWork.GetRequiredAsync<RouletteDay>(c.Id, cancellationToken);
        var access = await currentAccess.GetAsync(cancellationToken);
        access.EnsureManagement();
        access.EnsureTeam(day.ManagerId);
        if (c.BrokerIds.HasValue)
            await RouletteRules.EnsureBrokersAsync(unitOfWork, day.ManagerId, c.BrokerIds.Value, cancellationToken);

        day.Update(c.BrokerIds.Or(day.BrokerIds), c.NextIndex.Or(day.NextIndex),
            c.DistributedCount.Or(day.DistributedCount), c.UpdatedAt.Or(clock.GetLocalNow()));
        if (c.IsActive.HasValue) day.SetActive(c.IsActive.Value);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return day.ToDto();
    }
}

internal static class RouletteRules
{
    /// <summary>
    /// Corretores da roleta: existentes e da equipe (corretores do gerente ou o próprio gerente). A Roleta Geral (sem
    /// equipe) só aceita gerentes.
    /// </summary>
    public static async Task EnsureBrokersAsync(IUnitOfWork uow, string? managerId, IEnumerable<string> brokerIds,
        CancellationToken ct)
    {
        foreach (var brokerId in brokerIds.Distinct())
        {
            await uow.EnsureReferenceAsync<Broker>(brokerId, "brokerIds", ct);
            if (managerId is null)
            {
                var isManager = await uow.Repository<Account>().AnyAsync(
                    a => a.BrokerId == brokerId && a.Role == Catalogs.ManagerRole, ct);
                if (!isManager)
                    throw new DomainException($"A Roleta Geral só recebe gerentes: '{brokerId}' não é gerente.");
                continue;
            }
            var inTeam = await uow.Repository<Account>().AnyAsync(
                a => a.BrokerId == brokerId && (a.ManagerId == managerId || a.Id == managerId), ct);
            if (!inTeam) throw new DomainException($"O corretor '{brokerId}' não é da equipe desta roleta.");
        }
    }
}
