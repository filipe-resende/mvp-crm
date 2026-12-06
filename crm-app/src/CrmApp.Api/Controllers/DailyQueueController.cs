using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Features.DailyQueue;
using Microsoft.AspNetCore.Mvc;

namespace CrmApp.Api.Controllers;

[ApiController]
[Route("api/dailyQueue")]
[Tags("Performance do dia")]
public sealed class DailyQueueController(ISender sender) : ControllerBase
{
    /// <summary>Fila de trabalho. Filtros: brokerId, kind (tarefa|lead|visita), pending (true|false).</summary>
    [HttpGet]
    public Task<IReadOnlyList<QueueItemDto>> List([FromQuery] string? brokerId, [FromQuery] string? kind,
        [FromQuery] bool? pending, CancellationToken ct) => sender.Send(new GetQueueItemsQuery(brokerId, kind, pending), ct);

    [HttpGet("{id}")]
    public Task<QueueItemDto> GetById(string id, CancellationToken ct) => sender.Send(new GetQueueItemByIdQuery(id), ct);

    /// <summary>Conclui/reabre (completedAt) ou registra último contato (lastContactAt).</summary>
    [HttpPatch("{id}")]
    public Task<QueueItemDto> Update(string id, UpdateQueueItemCommand body, CancellationToken ct) =>
        sender.Send(body with { Id = id }, ct);
}

[ApiController]
[Route("api/interactions")]
[Tags("Performance do dia")]
public sealed class InteractionsController(ISender sender) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<InteractionDto>> List([FromQuery] string? queueItemId, [FromQuery] string? brokerId,
        CancellationToken ct) => sender.Send(new GetInteractionsQuery(queueItemId, brokerId), ct);

    /// <summary>Registra um contato e atualiza o lastContactAt do item da fila na mesma transação.</summary>
    [HttpPost]
    [ProducesResponseType<InteractionDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<InteractionDto>> Create(CreateInteractionCommand command, CancellationToken ct)
    {
        var created = await sender.Send(command, ct);
        return Created($"/api/interactions/{created.Id}", created);
    }
}
