using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Features.Dashboard;
using CrmApp.Application.Features.DutySchedule;
using CrmApp.Application.Features.Sales;
using Microsoft.AspNetCore.Mvc;

namespace CrmApp.Api.Controllers;

[ApiController]
[Route("api")]
[Tags("Dashboard")]
public sealed class MetricsController(ISender sender) : ControllerBase
{
    /// <summary>Consolidado diário da equipe. Filtros: from, to (yyyy-MM-dd), managerId (equipe), brokerId.</summary>
    [HttpGet("dashboardDaily")]
    public Task<IReadOnlyList<DashboardDailyDto>> DashboardDaily([FromQuery] DateOnly? from, [FromQuery] DateOnly? to,
        [FromQuery] string? managerId, [FromQuery] string? brokerId, CancellationToken ct) =>
        sender.Send(new GetDashboardDailyQuery(from, to, managerId, brokerId), ct);

    /// <summary>Consolidado diário por corretor. Filtros: from, to, brokerId.</summary>
    [HttpGet("brokerDaily")]
    public Task<IReadOnlyList<BrokerDailyDto>> BrokerDaily([FromQuery] DateOnly? from, [FromQuery] DateOnly? to,
        [FromQuery] string? brokerId, CancellationToken ct) => sender.Send(new GetBrokerDailyQuery(from, to, brokerId), ct);

    /// <summary>Indicadores atuais por corretor (leads ativos, quentes, fechamentos).</summary>
    [HttpGet("brokerStats")]
    public Task<IReadOnlyList<BrokerStatsDto>> BrokerStats(CancellationToken ct) => sender.Send(new GetBrokerStatsQuery(), ct);

    /// <summary>Leads recebidos por dia e planilha. Só gerente regional, diretor e superadmin (403 nos demais).</summary>
    [HttpGet("leadsReceived")]
    public Task<LeadsReceivedDto> LeadsReceived(CancellationToken ct) => sender.Send(new GetLeadsReceivedQuery(), ct);

    /// <summary>Vendas concluídas. Filtros: brokerId, from, to.</summary>
    [HttpGet("sales")]
    public Task<IReadOnlyList<SaleDto>> Sales([FromQuery] string? brokerId, [FromQuery] DateTimeOffset? from,
        [FromQuery] DateTimeOffset? to, CancellationToken ct) => sender.Send(new GetSalesQuery(brokerId, from, to), ct);

    /// <summary>Escala de plantão. Filtros: from, to (yyyy-MM-dd).</summary>
    [HttpGet("dutySchedule")]
    public Task<IReadOnlyList<DutyShiftDto>> DutySchedule([FromQuery] DateOnly? from, [FromQuery] DateOnly? to,
        CancellationToken ct) => sender.Send(new GetDutyScheduleQuery(from, to), ct);
}
