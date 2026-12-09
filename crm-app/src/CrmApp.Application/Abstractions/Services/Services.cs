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

/// <summary>Título e abas de uma planilha Google.</summary>
public sealed record SpreadsheetInfo(string Title, IReadOnlyList<string> Tabs);

/// <summary>Falha ao acessar o Google Sheets; <see cref="StatusCode"/> é o HTTP devolvido pelo Google (null = sem resposta).</summary>
public sealed class GoogleSheetsException(string message, int? statusCode = null, Exception? inner = null)
    : Exception(message, inner)
{
    public int? StatusCode { get; } = statusCode;
}

/// <summary>Leitura de planilhas Google com a service account configurada no servidor (chave JSON fora do banco).</summary>
public interface IGoogleSheetsReader
{
    /// <summary>E-mail (<c>client_email</c>) da chave configurada no servidor; null quando não há chave.</summary>
    string? CredentialEmail { get; }

    Task<SpreadsheetInfo> GetSpreadsheetAsync(string sheetId, CancellationToken cancellationToken);

    /// <summary>Primeira linha (cabeçalho) da aba.</summary>
    Task<IReadOnlyList<string>> GetHeaderAsync(string sheetId, string tab, CancellationToken cancellationToken);

    /// <summary>
    /// Todas as linhas (cabeçalho incluído) das abas informadas, numa única chamada ao Google (values:batchGet).
    /// As abas precisam existir na planilha.
    /// </summary>
    Task<IReadOnlyDictionary<string, IReadOnlyList<IReadOnlyList<string>>>> GetRowsAsync(
        string sheetId, IReadOnlyList<string> tabs, CancellationToken cancellationToken);
}

/// <summary>
/// Acorda o serviço de sincronização do Meta Ads antes do próximo ciclo (ex.: "Sincronizar Planilha Agora").
/// </summary>
public interface IMetaAdsSyncSignal
{
    void Request();

    /// <summary>Espera o próximo pedido ou o fim do intervalo, o que vier primeiro.</summary>
    Task WaitAsync(TimeSpan timeout, CancellationToken cancellationToken);
}

/// <summary>Usuário autenticado na requisição atual (claim "sub" do JWT).</summary>
public interface ICurrentUser
{
    string? Id { get; }
    bool IsAuthenticated { get; }
}
