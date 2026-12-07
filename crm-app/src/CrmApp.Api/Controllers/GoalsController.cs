using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Features.Goals;
using Microsoft.AspNetCore.Mvc;

namespace CrmApp.Api.Controllers;

[ApiController]
[Route("api/goals")]
[Tags("Geração de demanda")]
public sealed class GoalsController(ISender sender) : ControllerBase
{
    /// <summary>Metas. Filtros: month (aaaa-mm), scope (equipe|individual), userId.</summary>
    [HttpGet]
    public Task<IReadOnlyList<GoalDto>> List([FromQuery] string? month, [FromQuery] string? scope,
        [FromQuery] string? userId, CancellationToken ct) => sender.Send(new GetGoalsQuery(month, scope, userId), ct);

    /// <summary>Cria ou substitui a meta da equipe no mês: { vgvTarget, visitsTarget, foldersTarget }.</summary>
    [HttpPut("team/{month}")]
    public Task<GoalDto> SaveTeam(string month, SaveTeamGoalCommand body, CancellationToken ct) =>
        sender.Send(body with { Month = month }, ct);

    /// <summary>Cria ou substitui a meta individual do usuário autenticado no mês.</summary>
    [HttpPut("me/{month}")]
    public Task<GoalDto> SaveMine(string month, SaveMyGoalCommand body, CancellationToken ct) =>
        sender.Send(body with { Month = month }, ct);
}

[ApiController]
[Route("api/demandMetrics")]
[Tags("Geração de demanda")]
public sealed class DemandMetricsController(ISender sender) : ControllerBase
{
    /// <summary>
    /// Realizado do mês (visitas, pastas, vendas e VGV) e taxas de conversão do funil, a partir do leadHistory.
    /// Sem base suficiente no mês, as taxas usam os últimos 3 meses (ratesBasis = ultimos-3-meses).
    /// </summary>
    [HttpGet]
    public Task<DemandMetricsDto> Get([FromQuery] string month, [FromQuery] string? brokerId, CancellationToken ct) =>
        sender.Send(new GetDemandMetricsQuery(month, brokerId), ct);
}
