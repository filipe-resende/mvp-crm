using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Features.Launches;
using Microsoft.AspNetCore.Mvc;

namespace CrmApp.Api.Controllers;

[ApiController]
[Route("api/launches")]
[Tags("Lançamentos")]
public sealed class LaunchesController(ISender sender) : ControllerBase
{
    /// <summary>
    /// Lançamentos (destaques primeiro, depois por nome), cada um com o resumo do espelho de vendas
    /// (<c>units</c>: total, disponíveis, reservadas e vendidas). Filtro opcional:
    /// status (breve-lancamento|em-construcao|fase-final|pronto-morar).
    /// </summary>
    [HttpGet]
    public Task<IReadOnlyList<LaunchDto>> List([FromQuery] string? status, CancellationToken ct) =>
        sender.Send(new GetLaunchesQuery(status), ct);

    [HttpGet("{id}")]
    public Task<LaunchDto> GetById(string id, CancellationToken ct) => sender.Send(new GetLaunchByIdQuery(id), ct);

    /// <summary>Cadastra um lançamento (409 se já existir outro com o mesmo nome).</summary>
    [HttpPost]
    [ProducesResponseType<LaunchDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<LaunchDto>> Create(CreateLaunchCommand command, CancellationToken ct)
    {
        var created = await sender.Send(command, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    /// <summary>Atualização parcial dos dados técnicos e comerciais do lançamento.</summary>
    [HttpPatch("{id}")]
    public Task<LaunchDto> Update(string id, UpdateLaunchCommand body, CancellationToken ct) =>
        sender.Send(body with { Id = id }, ct);

    /// <summary>Exclui o lançamento e todas as suas unidades.</summary>
    [HttpDelete("{id}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(string id, CancellationToken ct)
    {
        await sender.Send(new DeleteLaunchCommand(id), ct);
        return NoContent();
    }
}

[ApiController]
[Route("api/launchUnits")]
[Tags("Lançamentos")]
public sealed class LaunchUnitsController(ISender sender) : ControllerBase
{
    /// <summary>Unidades do espelho de vendas. Filtros: launchId e status (disponivel|reservada|vendida).</summary>
    [HttpGet]
    public Task<IReadOnlyList<LaunchUnitDto>> List([FromQuery] string? launchId, [FromQuery] string? status,
        CancellationToken ct) => sender.Send(new GetLaunchUnitsQuery(launchId, status), ct);

    [HttpGet("{id}")]
    public Task<LaunchUnitDto> GetById(string id, CancellationToken ct) => sender.Send(new GetLaunchUnitByIdQuery(id), ct);

    /// <summary>Adiciona uma unidade (409 se o código já existir no lançamento).</summary>
    [HttpPost]
    [ProducesResponseType<LaunchUnitDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<LaunchUnitDto>> Create(CreateLaunchUnitCommand command, CancellationToken ct)
    {
        var created = await sender.Send(command, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    /// <summary>Atualização parcial: reservar, vender ou liberar (<c>status</c>), ou corrigir código, área e preço.</summary>
    [HttpPatch("{id}")]
    public Task<LaunchUnitDto> Update(string id, UpdateLaunchUnitCommand body, CancellationToken ct) =>
        sender.Send(body with { Id = id }, ct);

    [HttpDelete("{id}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(string id, CancellationToken ct)
    {
        await sender.Send(new DeleteLaunchUnitCommand(id), ct);
        return NoContent();
    }
}
