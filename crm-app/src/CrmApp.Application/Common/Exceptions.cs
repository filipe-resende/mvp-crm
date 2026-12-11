namespace CrmApp.Application.Common;

/// <summary>Recurso inexistente (HTTP 404).</summary>
public sealed class NotFoundException(string resource, string id)
    : Exception($"{resource} '{id}' não encontrado.");

/// <summary>Conflito com o estado atual, como duplicidade (HTTP 409).</summary>
public sealed class ConflictException(string message) : Exception(message);

/// <summary>Credenciais inválidas (HTTP 401).</summary>
public sealed class UnauthorizedException(string message) : Exception(message);

/// <summary>Usuário autenticado sem permissão para a operação (HTTP 403).</summary>
public sealed class ForbiddenException(string message) : Exception(message);

/// <summary>Tentativas demais em pouco tempo (HTTP 429). <see cref="RetryAfter"/> vai no cabeçalho Retry-After.</summary>
public sealed class TooManyRequestsException(string message, TimeSpan retryAfter) : Exception(message)
{
    public TimeSpan RetryAfter { get; } = retryAfter;
}
