using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Features.Users;
using CrmApp.Api.Infrastructure;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace CrmApp.Api.Controllers;

[ApiController]
[Route("api/auth")]
[Tags("Autenticação")]
public sealed class AuthController(ISender sender) : ControllerBase
{
    /// <summary>
    /// Autentica por e-mail e senha (comparação de hash) e devolve um JWT Bearer. Limites: tentativas por minuto por IP
    /// e bloqueio temporário do e-mail depois de senhas erradas seguidas (429 com Retry-After).
    /// </summary>
    [AllowAnonymous]
    [EnableRateLimiting(SessionSecurity.LoginRateLimitPolicy)]
    [HttpPost("login")]
    [ProducesResponseType<LoginResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public Task<LoginResponse> Login(LoginQuery query, CancellationToken ct) => sender.Send(query, ct);

    /// <summary>Usuário dono do token.</summary>
    [AllowWhilePasswordChangePending]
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

    /// <summary>
    /// Troca a senha validando a senha atual. Encerra as outras sessões do usuário e devolve um login novo (token e
    /// acesso), que substitui o da sessão atual.
    /// </summary>
    [AllowWhilePasswordChangePending]
    [HttpPut("{id}/password")]
    [ProducesResponseType<LoginResponse>(StatusCodes.Status200OK)]
    public Task<LoginResponse> ChangePassword(string id, ChangePasswordCommand body, CancellationToken ct) =>
        sender.Send(body with { Id = id }, ct);
}
