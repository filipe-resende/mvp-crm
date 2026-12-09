using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Features.LeadHistory;
using CrmApp.Application.Features.LeadImports;
using CrmApp.Application.Features.Leads;
using Microsoft.AspNetCore.Mvc;

namespace CrmApp.Api.Controllers;

[ApiController]
[Route("api/leads")]
[Tags("Leads")]
public sealed class LeadsController(ISender sender) : ControllerBase
{
    /// <summary>
    /// Lista os leads visíveis ao usuário: gerente regional, diretor e superadmin veem todas as equipes; gerente, a
    /// dele; corretor, os encaminhados a ele. Filtros opcionais: stageId, originId, brokerId, managerId (equipe).
    /// </summary>
    [HttpGet]
    public Task<IReadOnlyList<LeadDto>> List([FromQuery] string? stageId, [FromQuery] string? originId,
        [FromQuery] string? brokerId, [FromQuery] string? managerId, CancellationToken ct) =>
        sender.Send(new GetLeadsQuery(stageId, originId, brokerId, managerId), ct);

    [HttpGet("{id}")]
    public Task<LeadDto> GetById(string id, CancellationToken ct) => sender.Send(new GetLeadByIdQuery(id), ct);

    [HttpPost]
    [ProducesResponseType<LeadDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<LeadDto>> Create(CreateLeadCommand command, CancellationToken ct)
    {
        var lead = await sender.Send(command, ct);
        return CreatedAtAction(nameof(GetById), new { id = lead.Id }, lead);
    }

    /// <summary>Atualização parcial: mover de etapa, atribuir corretor, trocar origem, editar dados.</summary>
    [HttpPatch("{id}")]
    public Task<LeadDto> Update(string id, UpdateLeadCommand body, CancellationToken ct) =>
        sender.Send(body with { Id = id }, ct);

    [HttpDelete("{id}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(string id, CancellationToken ct)
    {
        await sender.Send(new DeleteLeadCommand(id), ct);
        return NoContent();
    }
}

[ApiController]
[Route("api/leadHistory")]
[Tags("Leads")]
public sealed class LeadHistoryController(ISender sender) : ControllerBase
{
    /// <summary>Base histórica (relatórios). Filtros: brokerId, originId, stageId, createdFrom, createdTo.</summary>
    [HttpGet]
    public Task<IReadOnlyList<LeadHistoryDto>> List([FromQuery] string? brokerId, [FromQuery] string? originId,
        [FromQuery] string? stageId, [FromQuery] DateTimeOffset? createdFrom, [FromQuery] DateTimeOffset? createdTo,
        CancellationToken ct) =>
        sender.Send(new GetLeadHistoryQuery(brokerId, originId, stageId, createdFrom, createdTo), ct);
}

[ApiController]
[Route("api/leadImports")]
[Tags("Importação")]
public sealed class LeadImportsController(ISender sender) : ControllerBase
{
    /// <summary>Importações, da mais recente para a mais antiga.</summary>
    [HttpGet]
    public Task<IReadOnlyList<LeadImportDto>> List(CancellationToken ct) => sender.Send(new GetLeadImportsQuery(), ct);

    /// <summary>Registra uma solicitação de importação (status "pendente").</summary>
    [HttpPost]
    [ProducesResponseType<LeadImportDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<LeadImportDto>> Create(CreateLeadImportCommand command, CancellationToken ct)
    {
        var created = await sender.Send(command, ct);
        return Created($"/api/leadImports/{created.Id}", created);
    }
}
