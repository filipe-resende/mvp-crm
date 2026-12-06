using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.RouletteDays;

public sealed record RouletteDayDto(string Id, DateOnly Date, IReadOnlyList<string> BrokerIds, int NextIndex,
    int DistributedCount, DateTimeOffset UpdatedAt);

internal static class RouletteMapping
{
    public static RouletteDayDto ToDto(this RouletteDay r) =>
        new(r.Id, r.Date, r.BrokerIds, r.NextIndex, r.DistributedCount, r.UpdatedAt);
}

public sealed record GetRouletteDaysQuery(DateOnly? Date) : IQuery<IReadOnlyList<RouletteDayDto>>;

public sealed record GetRouletteDayByIdQuery(string Id) : IQuery<RouletteDayDto>;

public sealed record CreateRouletteDayCommand(DateOnly Date, IReadOnlyList<string> BrokerIds, int? NextIndex,
    int? DistributedCount, DateTimeOffset? UpdatedAt) : ICommand<RouletteDayDto>;

public sealed record UpdateRouletteDayCommand : ICommand<RouletteDayDto>
{
    public string Id { get; init; } = string.Empty;
    public Optional<IReadOnlyList<string>> BrokerIds { get; init; }
    public Optional<int> NextIndex { get; init; }
    public Optional<int> DistributedCount { get; init; }
    public Optional<DateTimeOffset> UpdatedAt { get; init; }
}

internal sealed class RouletteQueryHandlers(IReadDbContext db) :
    IQueryHandler<GetRouletteDaysQuery, IReadOnlyList<RouletteDayDto>>,
    IQueryHandler<GetRouletteDayByIdQuery, RouletteDayDto>
{
    public async Task<IReadOnlyList<RouletteDayDto>> Handle(GetRouletteDaysQuery q, CancellationToken cancellationToken)
    {
        var days = db.Query<RouletteDay>();
        if (q.Date is { } date) days = days.Where(d => d.Date == date);
        return (await days.OrderByDescending(d => d.Date).ToListAsync(cancellationToken)).Select(d => d.ToDto()).ToList();
    }

    public async Task<RouletteDayDto> Handle(GetRouletteDayByIdQuery q, CancellationToken cancellationToken) =>
        (await db.Query<RouletteDay>().FirstOrDefaultAsync(d => d.Id == q.Id, cancellationToken)
         ?? throw new NotFoundException(nameof(RouletteDay), q.Id)).ToDto();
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

internal sealed class CreateRouletteDayCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock)
    : ICommandHandler<CreateRouletteDayCommand, RouletteDayDto>
{
    public async Task<RouletteDayDto> Handle(CreateRouletteDayCommand c, CancellationToken cancellationToken)
    {
        if (await unitOfWork.Repository<RouletteDay>().AnyAsync(d => d.Date == c.Date, cancellationToken))
            throw new ConflictException($"Já existe uma roleta para {c.Date:yyyy-MM-dd}.");
        await RouletteRules.EnsureBrokersAsync(unitOfWork, c.BrokerIds, cancellationToken);

        var day = new RouletteDay(Entity.NewId(), c.Date, c.BrokerIds, c.NextIndex ?? 0, c.DistributedCount ?? 0,
            c.UpdatedAt ?? clock.GetLocalNow());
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

internal sealed class UpdateRouletteDayCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock)
    : ICommandHandler<UpdateRouletteDayCommand, RouletteDayDto>
{
    public async Task<RouletteDayDto> Handle(UpdateRouletteDayCommand c, CancellationToken cancellationToken)
    {
        var day = await unitOfWork.GetRequiredAsync<RouletteDay>(c.Id, cancellationToken);
        if (c.BrokerIds.HasValue) await RouletteRules.EnsureBrokersAsync(unitOfWork, c.BrokerIds.Value, cancellationToken);

        day.Update(c.BrokerIds.Or(day.BrokerIds), c.NextIndex.Or(day.NextIndex),
            c.DistributedCount.Or(day.DistributedCount), c.UpdatedAt.Or(clock.GetLocalNow()));
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return day.ToDto();
    }
}

internal static class RouletteRules
{
    public static async Task EnsureBrokersAsync(IUnitOfWork uow, IEnumerable<string> brokerIds, CancellationToken ct)
    {
        foreach (var brokerId in brokerIds.Distinct())
            await uow.EnsureReferenceAsync<Broker>(brokerId, "brokerIds", ct);
    }
}
