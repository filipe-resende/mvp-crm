using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace CrmApp.Infrastructure.Integrations.GoogleSheets;

/// <summary>
/// Configuração da chave da service account do Google (seção "GoogleSheets"). A chave é secreta: informe o caminho
/// de um arquivo fora do repositório (<c>GoogleSheets__CredentialsPath</c>) ou o JSON inteiro
/// (<c>GoogleSheets__CredentialsJson</c>) por variável de ambiente. Nunca grave a chave no banco nem no git.
/// </summary>
public sealed class GoogleSheetsOptions
{
    public const string SectionName = "GoogleSheets";

    public string? CredentialsPath { get; set; }
    public string? CredentialsJson { get; set; }
    public string OAuthBaseUrl { get; set; } = "https://oauth2.googleapis.com";
    public string SheetsBaseUrl { get; set; } = "https://sheets.googleapis.com/v4";
    public string DriveBaseUrl { get; set; } = "https://www.googleapis.com/drive/v3";
}

/// <summary>
/// Chave da service account carregada na inicialização e o token de acesso em cache (singleton). O token é renovado
/// pelo <see cref="GoogleSheetsReader"/> quando falta menos de 1 minuto para expirar.
/// </summary>
internal sealed class GoogleServiceAccount : IDisposable
{
    public GoogleServiceAccount(IOptions<GoogleSheetsOptions> options)
    {
        var json = ReadJson(options.Value);
        if (json is null) return;

        var file = JsonSerializer.Deserialize<KeyFile>(json)
                   ?? throw new InvalidOperationException("GoogleSheets: chave da service account vazia.");
        if (string.IsNullOrWhiteSpace(file.ClientEmail) || string.IsNullOrWhiteSpace(file.PrivateKey))
            throw new InvalidOperationException("GoogleSheets: a chave precisa ter client_email e private_key.");

        Rsa = RSA.Create();
        Rsa.ImportFromPem(file.PrivateKey);
        ClientEmail = file.ClientEmail.Trim().ToLowerInvariant();
        TokenAudience = string.IsNullOrWhiteSpace(file.TokenUri) ? "https://oauth2.googleapis.com/token" : file.TokenUri;
        SigningKey = new RsaSecurityKey(Rsa) { KeyId = file.PrivateKeyId };
    }

    public string? ClientEmail { get; }
    public string TokenAudience { get; } = string.Empty;
    public RsaSecurityKey? SigningKey { get; }
    private RSA? Rsa { get; }

    public SemaphoreSlim TokenLock { get; } = new(1, 1);
    public string? AccessToken { get; set; }
    public DateTimeOffset AccessTokenExpiresAt { get; set; }

    private static string? ReadJson(GoogleSheetsOptions options)
    {
        if (!string.IsNullOrWhiteSpace(options.CredentialsJson)) return options.CredentialsJson;
        if (string.IsNullOrWhiteSpace(options.CredentialsPath)) return null;
        if (!File.Exists(options.CredentialsPath))
            throw new InvalidOperationException($"GoogleSheets: arquivo da chave não encontrado em '{options.CredentialsPath}'.");
        return File.ReadAllText(options.CredentialsPath);
    }

    public void Dispose()
    {
        Rsa?.Dispose();
        TokenLock.Dispose();
    }

    private sealed record KeyFile(
        [property: JsonPropertyName("client_email")] string? ClientEmail,
        [property: JsonPropertyName("private_key")] string? PrivateKey,
        [property: JsonPropertyName("private_key_id")] string? PrivateKeyId,
        [property: JsonPropertyName("token_uri")] string? TokenUri);
}
