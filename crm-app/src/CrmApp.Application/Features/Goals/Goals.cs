using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Abstractions.Services;
using CrmApp.Application.Common;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.Goals;

public sealed record GoalDto(string Id, string Month, string Scope, string? UserId, decimal VgvTarget, int VisitsTarget,
    int FoldersTarget, DateTimeOffset UpdatedAt);

/// <summary>
/// Realizado do mês e taxas de conversão, calculados a partir da base histórica (<c>leadHistory</c>).
/// As taxas vão de 0 a 1 e são <c>null</c> quando não há base. <c>RatesBasis</c>: <c>mes</c> quando o próprio mês
/// tem dados suficientes; <c>ultimos-3-meses</c> quando foi preciso ampliar a janela (ex.: início do mês).
/// </summary>
public sealed record DemandMetricsDto(
    string Month,
    string? BrokerId,
    int Leads,
    int VisitsScheduled,
    int VisitsDone,
    int Folders,
    int Sales,
    decimal SalesValue,
    double? LeadToScheduledRate,
    double? ScheduledToVisitedRate,
    double? VisitedToSaleRate,
    string RatesBasis,
    int RatesLeads,
    DateOnly RatesFrom,
    DateOnly RatesTo);

internal static class GoalMapping
{
    public static GoalDto ToDto(this Goal g) =>
        new(g.Id, g.Month, g.Scope, g.UserId, g.VgvTarget, g.VisitsTarget, g.FoldersTarget, g.UpdatedAt);
}

// ---------- Metas ----------

/// <summary>Metas filtradas por mês (aaaa-mm), escopo (equipe|individual) e usuário.</summary>
public sealed record GetGoalsQuery(string? Month, string? Scope, string? UserId) : IQuery<IReadOnlyList<GoalDto>>;

/// <summary>Cria ou substitui a meta (PUT). <c>Month</c> vem da rota.</summary>
public abstract record SaveGoalCommand : ICommand<GoalDto>
{
    public string Month { get; init; } = string.Empty;
    public decimal VgvTarget { get; init; }
    public int VisitsTarget { get; init; }
    public int FoldersTarget { get; init; }
}

/// <summary>Meta global da equipe no mês.</summary>
public sealed record SaveTeamGoalCommand : SaveGoalCommand;

/// <summary>Meta individual do usuário autenticado no mês.</summary>
public sealed record SaveMyGoalCommand : SaveGoalCommand;

internal sealed class GetGoalsQueryHandler(IReadDbContext db, ICurrentAccess currentAccess, ICurrentUser currentUser)
    : IQueryHandler<GetGoalsQuery, IReadOnlyList<GoalDto>>
{
    public async Task<IReadOnlyList<GoalDto>> Handle(GetGoalsQuery q, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var goals = db.Query<Goal>();
        // Corretor: a meta da equipe (só leitura) e a própria meta individual.
        if (access.IsBroker)
        {
            var userId = currentUser.Id;
            goals = goals.Where(g => g.Scope == Goal.TeamScope || g.UserId == userId);
        }
        if (q.Month is not null) goals = goals.Where(g => g.Month == q.Month);
        if (q.Scope is not null) goals = goals.Where(g => g.Scope == q.Scope);
        if (q.UserId is not null) goals = goals.Where(g => g.UserId == q.UserId);
        var rows = await goals.OrderByDescending(g => g.Month).ThenBy(g => g.Scope).ThenBy(g => g.UserId)
            .ToListAsync(cancellationToken);
        return rows.Select(g => g.ToDto()).ToList();
    }
}

internal abstract class SaveGoalCommandValidator<T> : AbstractValidator<T> where T : SaveGoalCommand
{
    protected SaveGoalCommandValidator()
    {
        RuleFor(x => x.Month).Matches(@"^\d{4}-(0[1-9]|1[0-2])$").WithMessage("Use o formato aaaa-mm (ex.: 2026-12).");
        RuleFor(x => x.VgvTarget).GreaterThanOrEqualTo(0);
        RuleFor(x => x.VisitsTarget).GreaterThanOrEqualTo(0);
        RuleFor(x => x.FoldersTarget).GreaterThanOrEqualTo(0);
    }
}

internal sealed class SaveTeamGoalCommandValidator : SaveGoalCommandValidator<SaveTeamGoalCommand>;

internal sealed class SaveMyGoalCommandValidator : SaveGoalCommandValidator<SaveMyGoalCommand>;

internal sealed class SaveTeamGoalCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock, ICurrentAccess currentAccess)
    : ICommandHandler<SaveTeamGoalCommand, GoalDto>
{
    public async Task<GoalDto> Handle(SaveTeamGoalCommand c, CancellationToken cancellationToken)
    {
        // A meta da equipe é definida pela gerência; para o corretor ela é só leitura (403).
        (await currentAccess.GetAsync(cancellationToken)).EnsureManagement();
        return await GoalRules.UpsertAsync(unitOfWork, c, Goal.TeamScope, null, clock.GetLocalNow(), cancellationToken);
    }
}

internal sealed class SaveMyGoalCommandHandler(IUnitOfWork unitOfWork, ICurrentUser currentUser, TimeProvider clock)
    : ICommandHandler<SaveMyGoalCommand, GoalDto>
{
    public Task<GoalDto> Handle(SaveMyGoalCommand c, CancellationToken cancellationToken)
    {
        var userId = currentUser.Id ?? throw new UnauthorizedException("Usuário não identificado no token.");
        return GoalRules.UpsertAsync(unitOfWork, c, Goal.IndividualScope, userId, clock.GetLocalNow(), cancellationToken);
    }
}

internal static class GoalRules
{
    public static async Task<GoalDto> UpsertAsync(IUnitOfWork uow, SaveGoalCommand c, string scope, string? userId,
        DateTimeOffset now, CancellationToken ct)
    {
        var repository = uow.Repository<Goal>();
        var goal = (await repository.ListAsync(g => g.Month == c.Month && g.Scope == scope && g.UserId == userId, ct))
            .FirstOrDefault();

        if (goal is null)
        {
            goal = new Goal(Entity.NewId(), c.Month, scope, userId, c.VgvTarget, c.VisitsTarget, c.FoldersTarget, now);
            repository.Add(goal);
        }
        else
        {
            goal.SetTargets(c.VgvTarget, c.VisitsTarget, c.FoldersTarget, now);
        }

        await uow.SaveChangesAsync(ct);
        return goal.ToDto();
    }
}

// ---------- Indicadores da calculadora de demanda ----------

/// <summary>Realizado do mês (aaaa-mm) e taxas de conversão do funil; <c>brokerId</c> opcional.</summary>
public sealed record GetDemandMetricsQuery(string Month, string? BrokerId) : IQuery<DemandMetricsDto>;

internal sealed class GetDemandMetricsQueryValidator : AbstractValidator<GetDemandMetricsQuery>
{
    public GetDemandMetricsQueryValidator() =>
        RuleFor(x => x.Month).Matches(@"^\d{4}-(0[1-9]|1[0-2])$").WithMessage("Use o formato aaaa-mm (ex.: 2026-12).");
}

internal sealed class GetDemandMetricsQueryHandler(IReadDbContext db, ICurrentAccess currentAccess)
    : IQueryHandler<GetDemandMetricsQuery, DemandMetricsDto>
{
    /// <summary>Quantos meses olhar para trás quando o mês sozinho não tem base para alguma taxa.</summary>
    private const int FallbackMonths = 3;

    public async Task<DemandMetricsDto> Handle(GetDemandMetricsQuery q, CancellationToken cancellationToken)
    {
        var start = Goal.MonthStart(q.Month);
        var end = start.AddMonths(1);
        var access = await currentAccess.GetAsync(cancellationToken);
        var history = db.Query<LeadHistoryEntry>();
        // Corretor: realizado e taxas calculados só com os leads dele.
        var brokerId = access.IsBroker ? access.BrokerId : q.BrokerId;
        if (brokerId is not null) history = history.Where(h => h.BrokerId == brokerId);

        var month = await CountAsync(history, start, end, cancellationToken);
        var salesValue = await history.Where(h => h.ClosedAt >= start && h.ClosedAt < end)
            .SumAsync(h => h.SaleValue ?? 0, cancellationToken);

        // Taxas por eventos no período: agendamentos / leads, visitas / agendamentos, vendas / visitas.
        var basis = "mes";
        var ratesStart = start;
        var rates = month;
        if (!rates.HasAllRates)
        {
            basis = "ultimos-3-meses";
            ratesStart = end.AddMonths(-FallbackMonths);
            rates = await CountAsync(history, ratesStart, end, cancellationToken);
        }

        return new DemandMetricsDto(q.Month, q.BrokerId, month.Leads, month.Scheduled, month.Visited,
            month.Negotiations, month.Closed, salesValue,
            Rate(rates.Scheduled, rates.Leads), Rate(rates.Visited, rates.Scheduled), Rate(rates.Closed, rates.Visited),
            basis, rates.Leads, DateOnly.FromDateTime(ratesStart.DateTime), DateOnly.FromDateTime(end.AddDays(-1).DateTime));
    }

    private static async Task<FunnelCounts> CountAsync(IQueryable<LeadHistoryEntry> history, DateTimeOffset start,
        DateTimeOffset end, CancellationToken ct) =>
        new(await history.CountAsync(h => h.CreatedAt >= start && h.CreatedAt < end, ct),
            await history.CountAsync(h => h.ScheduledAt >= start && h.ScheduledAt < end, ct),
            await history.CountAsync(h => h.VisitedAt >= start && h.VisitedAt < end, ct),
            await history.CountAsync(h => h.NegotiationAt >= start && h.NegotiationAt < end, ct),
            await history.CountAsync(h => h.ClosedAt >= start && h.ClosedAt < end, ct));

    private static double? Rate(int numerator, int denominator) =>
        denominator == 0 ? null : Math.Round(Math.Min(1d, (double)numerator / denominator), 4);

    private sealed record FunnelCounts(int Leads, int Scheduled, int Visited, int Negotiations, int Closed)
    {
        /// <summary>A calculadora divide pelas três taxas, então nenhuma pode ser zero ou indefinida.</summary>
        public bool HasAllRates => Leads > 0 && Scheduled > 0 && Visited > 0 && Closed > 0;
    }
}
