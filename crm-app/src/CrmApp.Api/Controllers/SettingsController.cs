using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Features.Accounts;
using CrmApp.Application.Features.InviteCodes;
using CrmApp.Application.Features.MetaAds;
using CrmApp.Application.Features.RouletteDays;
using Microsoft.AspNetCore.Mvc;

namespace CrmApp.Api.Controllers;

[ApiController]
[Route("api/accounts")]
[Tags("Equipe")]
public sealed class AccountsController(ISender sender) : ControllerBase
{
    /// <summary>Contas da equipe. Filtros: status, role.</summary>
    [HttpGet]
    public Task<IReadOnlyList<AccountDto>> List([FromQuery] string? status, [FromQuery] string? role, CancellationToken ct) =>
        sender.Send(new GetAccountsQuery(status, role), ct);

    [HttpGet("{id}")]
    public Task<AccountDto> GetById(string id, CancellationToken ct) => sender.Send(new GetAccountByIdQuery(id), ct);

    /// <summary>Adiciona membro manualmente (status padrão "ativo").</summary>
    [HttpPost]
    [ProducesResponseType<AccountDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<AccountDto>> Create(CreateAccountCommand command, CancellationToken ct)
    {
        var created = await sender.Send(command, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    /// <summary>Aprovar/reprovar/suspender (status), redefinição de senha (passwordResetRequestedAt) e dados.</summary>
    [HttpPatch("{id}")]
    public Task<AccountDto> Update(string id, UpdateAccountCommand body, CancellationToken ct) =>
        sender.Send(body with { Id = id }, ct);

    [HttpDelete("{id}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(string id, CancellationToken ct)
    {
        await sender.Send(new DeleteAccountCommand(id), ct);
        return NoContent();
    }
}

[ApiController]
[Route("api/inviteCodes")]
[Tags("Equipe")]
public sealed class InviteCodesController(ISender sender) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<InviteCodeDto>> List(CancellationToken ct) => sender.Send(new GetInviteCodesQuery(), ct);

    [HttpPost]
    [ProducesResponseType<InviteCodeDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<InviteCodeDto>> Create(CreateInviteCodeCommand command, CancellationToken ct)
    {
        var created = await sender.Send(command, ct);
        return Created($"/api/inviteCodes/{created.Id}", created);
    }

    /// <summary>Revogar (revokedAt) ou ajustar usos/limite.</summary>
    [HttpPatch("{id}")]
    public Task<InviteCodeDto> Update(string id, UpdateInviteCodeCommand body, CancellationToken ct) =>
        sender.Send(body with { Id = id }, ct);
}

[ApiController]
[Route("api/rouletteDays")]
[Tags("Configurações")]
public sealed class RouletteDaysController(ISender sender) : ControllerBase
{
    /// <summary>Roletas. Filtro: date (yyyy-MM-dd) — no máximo uma por data.</summary>
    [HttpGet]
    public Task<IReadOnlyList<RouletteDayDto>> List([FromQuery] DateOnly? date, CancellationToken ct) =>
        sender.Send(new GetRouletteDaysQuery(date), ct);

    [HttpGet("{id}")]
    public Task<RouletteDayDto> GetById(string id, CancellationToken ct) => sender.Send(new GetRouletteDayByIdQuery(id), ct);

    [HttpPost]
    [ProducesResponseType<RouletteDayDto>(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<RouletteDayDto>> Create(CreateRouletteDayCommand command, CancellationToken ct)
    {
        var created = await sender.Send(command, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    /// <summary>Altera corretores, índice da fila e contagem distribuída.</summary>
    [HttpPatch("{id}")]
    public Task<RouletteDayDto> Update(string id, UpdateRouletteDayCommand body, CancellationToken ct) =>
        sender.Send(body with { Id = id }, ct);
}

[ApiController]
[Route("api/metaAdsSettings")]
[Tags("Configurações")]
public sealed class MetaAdsSettingsController(ISender sender) : ControllerBase
{
    [HttpGet]
    public Task<MetaAdsSettingsDto> Get(CancellationToken ct) => sender.Send(new GetMetaAdsSettingsQuery(), ct);

    [HttpPatch]
    public Task<MetaAdsSettingsDto> Update(UpdateMetaAdsSettingsCommand body, CancellationToken ct) => sender.Send(body, ct);
}
