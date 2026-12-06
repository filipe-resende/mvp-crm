using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Features.Users;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CrmApp.Api.Controllers;

[ApiController]
[Route("api/auth")]
[Tags("Autenticação")]
public sealed class AuthController(ISender sender) : ControllerBase
{
    /// <summary>Autentica por e-mail e senha (comparação de hash) e devolve um JWT Bearer.</summary>
    [AllowAnonymous]
    [HttpPost("login")]
    [ProducesResponseType<LoginResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public Task<LoginResponse> Login(LoginQuery query, CancellationToken ct) => sender.Send(query, ct);

    /// <summary>Usuário dono do token.</summary>
    [HttpGet("me")]
    public Task<UserDto> Me(CancellationToken ct) => sender.Send(new GetCurrentUserQuery(), ct);
}

[ApiController]
[Route("api/users")]
[Tags("Usuários")]
public sealed class UsersController(ISender sender) : ControllerBase
{
    [HttpGet("{id}")]
    public Task<UserDto> GetById(string id, CancellationToken ct) => sender.Send(new GetUserByIdQuery(id), ct);

    /// <summary>Atualiza o perfil (nome, e-mail, telefone, CRECI).</summary>
    [HttpPatch("{id}")]
    public Task<UserDto> Update(string id, UpdateUserCommand body, CancellationToken ct) =>
        sender.Send(body with { Id = id }, ct);

    /// <summary>Troca a senha validando a senha atual.</summary>
    [HttpPut("{id}/password")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> ChangePassword(string id, ChangePasswordCommand body, CancellationToken ct)
    {
        await sender.Send(body with { Id = id }, ct);
        return NoContent();
    }
}
