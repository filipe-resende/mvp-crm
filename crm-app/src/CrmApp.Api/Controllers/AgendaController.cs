using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Features.Agenda;
using Microsoft.AspNetCore.Mvc;

namespace CrmApp.Api.Controllers;

[ApiController]
[Route("api/stands")]
[Tags("Agenda")]
public sealed class StandsController(ISender sender) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<StandDto>> List(CancellationToken ct) => sender.Send(new GetStandsQuery(), ct);
}

[ApiController]
[Route("api/appointments")]
[Tags("Agenda")]
public sealed class AppointmentsController(ISender sender) : ControllerBase
{
    /// <summary>
    /// Agendamentos em ordem cronológica. Filtros: from/to (dias inclusivos, horário de Brasília),
    /// brokerId, standId, leadId, status (agendada|confirmada|realizada|nao-compareceu|cancelada),
    /// kind (visita|proposta|stand|retorno) e pending (true = agendada/confirmada; false = encerrados).
    /// Ex.: retornos pendentes = <c>?kind=retorno&amp;pending=true</c>.
    /// </summary>
    [HttpGet]
    public Task<IReadOnlyList<AppointmentDto>> List([FromQuery] DateOnly? from, [FromQuery] DateOnly? to,
        [FromQuery] string? brokerId, [FromQuery] string? standId, [FromQuery] string? leadId,
        [FromQuery] string? status, [FromQuery] string? kind, [FromQuery] bool? pending, CancellationToken ct) =>
        sender.Send(new GetAppointmentsQuery(from, to, brokerId, standId, leadId, status, kind, pending), ct);

    [HttpGet("{id}")]
    public Task<AppointmentDto> GetById(string id, CancellationToken ct) =>
        sender.Send(new GetAppointmentByIdQuery(id), ct);

    /// <summary>Agenda um compromisso (409 se o corretor já tiver outro no mesmo horário).</summary>
    [HttpPost]
    [ProducesResponseType<AppointmentDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<AppointmentDto>> Create(CreateAppointmentCommand command, CancellationToken ct)
    {
        var created = await sender.Send(command, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    /// <summary>Atualização parcial: reagendar, trocar stand/corretor, editar dados ou mudar o status.</summary>
    [HttpPatch("{id}")]
    public Task<AppointmentDto> Update(string id, UpdateAppointmentCommand body, CancellationToken ct) =>
        sender.Send(body with { Id = id }, ct);

    [HttpDelete("{id}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(string id, CancellationToken ct)
    {
        await sender.Send(new DeleteAppointmentCommand(id), ct);
        return NoContent();
    }
}

[ApiController]
[Route("api/scheduleShifts")]
[Tags("Agenda")]
public sealed class ScheduleShiftsController(ISender sender) : ControllerBase
{
    /// <summary>
    /// Turnos de escala (plantão no stand, plantão online, ação externa) em ordem de data e hora. Filtros: from/to
    /// (dias inclusivos) e brokerId. Corretor vê só os dele; gerente, os da equipe.
    /// </summary>
    [HttpGet]
    public Task<IReadOnlyList<ScheduleShiftDto>> List([FromQuery] DateOnly? from, [FromQuery] DateOnly? to,
        [FromQuery] string? brokerId, CancellationToken ct) =>
        sender.Send(new GetScheduleShiftsQuery(from, to, brokerId), ct);

    /// <summary>Adiciona um turno (gerência; 409 se o corretor já tiver turno sobreposto no dia).</summary>
    [HttpPost]
    [ProducesResponseType<ScheduleShiftDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<ScheduleShiftDto>> Create(CreateScheduleShiftCommand command, CancellationToken ct)
    {
        var created = await sender.Send(command, ct);
        return Created($"/api/scheduleShifts/{created.Id}", created);
    }

    [HttpDelete("{id}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(string id, CancellationToken ct)
    {
        await sender.Send(new DeleteScheduleShiftCommand(id), ct);
        return NoContent();
    }
}
