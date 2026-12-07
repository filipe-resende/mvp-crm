using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Features.Proposals;
using Microsoft.AspNetCore.Mvc;

namespace CrmApp.Api.Controllers;

[ApiController]
[Route("api/proposals")]
[Tags("Propostas Comerciais")]
public sealed class ProposalsController(ISender sender) : ControllerBase
{
    /// <summary>
    /// Propostas da mais recente para a mais antiga, com o empreendimento e o cliente resolvidos.
    /// Filtros: brokerId, table (caixa|direta|especial), status (rascunho|enviada|aceita|recusada), leadId, launchId.
    /// </summary>
    [HttpGet]
    public Task<IReadOnlyList<ProposalDto>> List([FromQuery] string? brokerId, [FromQuery] string? table,
        [FromQuery] string? status, [FromQuery] string? leadId, [FromQuery] string? launchId, CancellationToken ct) =>
        sender.Send(new GetProposalsQuery(brokerId, table, status, leadId, launchId), ct);

    [HttpGet("{id}")]
    public Task<ProposalDto> GetById(string id, CancellationToken ct) => sender.Send(new GetProposalByIdQuery(id), ct);

    /// <summary>Cria uma proposta (lançamento ou nome do empreendimento; lead ou nome do cliente).</summary>
    [HttpPost]
    [ProducesResponseType<ProposalDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<ProposalDto>> Create(CreateProposalCommand command, CancellationToken ct)
    {
        var created = await sender.Send(command, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    /// <summary>Atualização parcial: mudar o status ou corrigir os dados da proposta.</summary>
    [HttpPatch("{id}")]
    public Task<ProposalDto> Update(string id, UpdateProposalCommand body, CancellationToken ct) =>
        sender.Send(body with { Id = id }, ct);

    [HttpDelete("{id}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(string id, CancellationToken ct)
    {
        await sender.Send(new DeleteProposalCommand(id), ct);
        return NoContent();
    }
}
