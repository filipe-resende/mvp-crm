using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Features.Brokers;
using CrmApp.Application.Features.Lookups;
using CrmApp.Application.Features.Origins;
using CrmApp.Application.Features.OriginVariants;
using CrmApp.Application.Features.Stages;
using Microsoft.AspNetCore.Mvc;

namespace CrmApp.Api.Controllers;

[ApiController]
[Route("api/stages")]
[Tags("Etapas")]
public sealed class StagesController(ISender sender) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<StageDto>> List(CancellationToken ct) => sender.Send(new GetStagesQuery(), ct);

    [HttpGet("{id}")]
    public Task<StageDto> GetById(string id, CancellationToken ct) => sender.Send(new GetStageByIdQuery(id), ct);

    [HttpPatch("{id}")]
    public Task<StageDto> Update(string id, UpdateStageCommand body, CancellationToken ct) =>
        sender.Send(body with { Id = id }, ct);
}

[ApiController]
[Route("api/brokers")]
[Tags("Corretores")]
public sealed class BrokersController(ISender sender) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<BrokerDto>> List(CancellationToken ct) => sender.Send(new GetBrokersQuery(), ct);

    [HttpGet("{id}")]
    public Task<BrokerDto> GetById(string id, CancellationToken ct) => sender.Send(new GetBrokerByIdQuery(id), ct);
}

[ApiController]
[Route("api/origins")]
[Tags("Origens")]
public sealed class OriginsController(ISender sender) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<OriginDto>> List(CancellationToken ct) => sender.Send(new GetOriginsQuery(), ct);

    [HttpGet("{id}")]
    public Task<OriginDto> GetById(string id, CancellationToken ct) => sender.Send(new GetOriginByIdQuery(id), ct);

    [HttpPatch("{id}")]
    public Task<OriginDto> Update(string id, UpdateOriginCommand body, CancellationToken ct) =>
        sender.Send(body with { Id = id }, ct);
}

[ApiController]
[Route("api/originVariants")]
[Tags("Origens")]
public sealed class OriginVariantsController(ISender sender) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<OriginVariantDto>> List(CancellationToken ct) => sender.Send(new GetOriginVariantsQuery(), ct);

    [HttpDelete("{id}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(string id, CancellationToken ct)
    {
        await sender.Send(new DeleteOriginVariantCommand(id), ct);
        return NoContent();
    }
}

[ApiController]
[Route("api")]
[Tags("Tabelas de apoio")]
public sealed class LookupsController(ISender sender) : ControllerBase
{
    [HttpGet("sourcePages")]
    public Task<IReadOnlyList<SourcePageDto>> SourcePages(CancellationToken ct) => sender.Send(new GetSourcePagesQuery(), ct);

    [HttpGet("incomeRanges")]
    public Task<IReadOnlyList<IncomeRangeDto>> IncomeRanges(CancellationToken ct) => sender.Send(new GetIncomeRangesQuery(), ct);

    [HttpGet("typologies")]
    public Task<IReadOnlyList<TypologyDto>> Typologies(CancellationToken ct) => sender.Send(new GetTypologiesQuery(), ct);
}
