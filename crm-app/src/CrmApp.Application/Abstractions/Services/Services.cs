using CrmApp.Domain.Entities;

namespace CrmApp.Application.Abstractions.Services;

/// <summary>
/// Hash de senha de mão única. A senha nunca é armazenada: guarda-se apenas o hash (com salt),
/// e a verificação recalcula o hash da senha informada e compara em tempo constante.
/// </summary>
public interface IPasswordHasher
{
    string Hash(string password);
    bool Verify(string password, string passwordHash);
}

/// <summary>Token de acesso emitido no login.</summary>
public sealed record AccessToken(string Token, DateTimeOffset ExpiresAt);

/// <summary>Emissão de tokens JWT.</summary>
public interface ITokenService
{
    AccessToken CreateAccessToken(User user);
}

/// <summary>Usuário autenticado na requisição atual (claim "sub" do JWT).</summary>
public interface ICurrentUser
{
    string? Id { get; }
    bool IsAuthenticated { get; }
}
