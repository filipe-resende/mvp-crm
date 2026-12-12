using System.Net;
using CrmApp.Application.Abstractions.Services;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using Refit;

namespace CrmApp.Infrastructure.Integrations.GoogleSheets;

/// <summary>
/// Leitura de planilhas pela Google Sheets API v4 (clientes Refit), sem SDK do Google: o token de acesso vem do
/// fluxo de service account (JWT RS256 assinado com a chave privada, trocado em <c>/token</c>).
/// </summary>
internal sealed class GoogleSheetsReader(
    GoogleServiceAccount account,
    IGoogleOAuthApi oauthApi,
    IGoogleSheetsApi sheetsApi,
    IGoogleDriveApi driveApi,
    TimeProvider clock) : IGoogleSheetsReader
{
    // Leitura das planilhas + só os metadados do Drive (nome e quem compartilhou), nunca o conteúdo de outros arquivos.
    private const string Scope =
        "https://www.googleapis.com/auth/spreadsheets.readonly https://www.googleapis.com/auth/drive.metadata.readonly";

    private const string SpreadsheetQuery = "mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false";
    private const string DriveFields = "nextPageToken,files(id,name,sharingUser(emailAddress,displayName),owners(emailAddress,displayName))";
    private const int DrivePageSize = 100;
    private const int MaxDrivePages = 10;

    public string? CredentialEmail => account.ClientEmail;

    public async Task<SpreadsheetInfo> GetSpreadsheetAsync(string sheetId, CancellationToken cancellationToken)
    {
        var token = await GetAccessTokenAsync(cancellationToken);
        var body = await CallAsync(() => sheetsApi.GetSpreadsheetAsync(sheetId, token, cancellationToken), cancellationToken);
        return new SpreadsheetInfo(body.Properties?.Title ?? string.Empty,
            body.Sheets?.Select(s => s.Properties?.Title ?? string.Empty).Where(t => t.Length > 0).ToList() ?? []);
    }

    public async Task<IReadOnlyList<string>> GetHeaderAsync(string sheetId, string tab, CancellationToken cancellationToken)
    {
        var token = await GetAccessTokenAsync(cancellationToken);
        // Nome da aba entre aspas simples (aspas internas duplicadas), como exige a notação A1.
        var range = $"'{tab.Replace("'", "''")}'!1:1";
        var body = await CallAsync(() => sheetsApi.GetValuesAsync(sheetId, range, token, cancellationToken), cancellationToken);
        return body.Values?.FirstOrDefault()?.Select(v => v.ToString().Trim()).ToList() ?? [];
    }

    public async Task<IReadOnlyDictionary<string, IReadOnlyList<IReadOnlyList<string>>>> GetRowsAsync(
        string sheetId, IReadOnlyList<string> tabs, CancellationToken cancellationToken)
    {
        var result = new Dictionary<string, IReadOnlyList<IReadOnlyList<string>>>(StringComparer.Ordinal);
        if (tabs.Count == 0) return result;

        var token = await GetAccessTokenAsync(cancellationToken);
        // Só o nome da aba (entre aspas) = a aba inteira; a resposta vem na mesma ordem dos intervalos pedidos.
        var ranges = tabs.Select(tab => $"'{tab.Replace("'", "''")}'").ToList();
        var body = await CallAsync(() => sheetsApi.BatchGetValuesAsync(sheetId, ranges, token, cancellationToken),
            cancellationToken);
        var valueRanges = body.ValueRanges ?? [];
        for (var i = 0; i < tabs.Count; i++)
        {
            var values = i < valueRanges.Count ? valueRanges[i].Values : null;
            result[tabs[i]] = values?
                .Select(row => (IReadOnlyList<string>)row.Select(cell => cell.ToString().Trim()).ToList())
                .ToList() ?? [];
        }
        return result;
    }

    public async Task<IReadOnlyList<SharedSpreadsheet>> ListSharedSpreadsheetsAsync(CancellationToken cancellationToken)
    {
        var token = await GetAccessTokenAsync(cancellationToken);
        var result = new List<SharedSpreadsheet>();
        string? pageToken = null;
        for (var page = 0; page < MaxDrivePages; page++)
        {
            var current = pageToken;
            var body = await CallAsync(() => driveApi.ListFilesAsync(SpreadsheetQuery, DriveFields, DrivePageSize, current,
                token, cancellationToken), cancellationToken);
            foreach (var file in body.Files ?? [])
            {
                if (string.IsNullOrWhiteSpace(file.Id)) continue;
                var by = file.SharingUser?.EmailAddress is { Length: > 0 } ? file.SharingUser : file.Owners?.FirstOrDefault();
                result.Add(new SharedSpreadsheet(file.Id, file.Name ?? string.Empty, by?.EmailAddress, by?.DisplayName));
            }
            pageToken = body.NextPageToken;
            if (string.IsNullOrEmpty(pageToken)) break;
        }
        return result;
    }

    private async Task<string> GetAccessTokenAsync(CancellationToken cancellationToken)
    {
        if (account.SigningKey is null || account.ClientEmail is null)
            throw new GoogleSheetsException("A chave da service account não está configurada no servidor.");

        await account.TokenLock.WaitAsync(cancellationToken);
        try
        {
            var now = clock.GetUtcNow();
            if (account.AccessToken is not null && now < account.AccessTokenExpiresAt.AddMinutes(-1))
                return account.AccessToken;

            var assertion = new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
            {
                Issuer = account.ClientEmail,
                Audience = account.TokenAudience,
                IssuedAt = now.UtcDateTime,
                NotBefore = now.UtcDateTime,
                Expires = now.AddHours(1).UtcDateTime,
                Claims = new Dictionary<string, object> { ["scope"] = Scope },
                SigningCredentials = new SigningCredentials(account.SigningKey, SecurityAlgorithms.RsaSha256),
            });

            var form = new Dictionary<string, string>
            {
                ["grant_type"] = "urn:ietf:params:oauth:grant-type:jwt-bearer",
                ["assertion"] = assertion,
            };
            GoogleTokenResponse token;
            try
            {
                token = await CallAsync(() => oauthApi.ExchangeJwtAsync(form, cancellationToken), cancellationToken);
            }
            catch (GoogleSheetsException ex) when (ex.StatusCode is not null)
            {
                throw new GoogleSheetsException("O Google recusou a chave da service account.",
                    (int)HttpStatusCode.Unauthorized, ex);
            }

            if (string.IsNullOrEmpty(token.AccessToken))
                throw new GoogleSheetsException("O Google não devolveu o token de acesso.");
            account.AccessToken = token.AccessToken;
            account.AccessTokenExpiresAt = now.AddSeconds(token.ExpiresIn > 0 ? token.ExpiresIn : 3600);
            return token.AccessToken;
        }
        finally
        {
            account.TokenLock.Release();
        }
    }

    /// <summary>Converte as falhas do Refit/HTTP em <see cref="GoogleSheetsException"/> com o status do Google.</summary>
    private static async Task<T> CallAsync<T>(Func<Task<T>> call, CancellationToken cancellationToken)
    {
        try
        {
            return await call();
        }
        catch (ApiException ex) when (ex.IsSuccessStatusCode())
        {
            // 2xx com corpo que não deu para ler (o Refit também usa ApiException para isso): não é erro de permissão.
            throw new GoogleSheetsException(
                $"Resposta inesperada do Google: {ex.InnerException?.Message ?? ex.Message}", null, ex);
        }
        catch (ApiException ex)
        {
            throw new GoogleSheetsException($"O Google respondeu {(int)ex.StatusCode}.", (int)ex.StatusCode, ex);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException && !cancellationToken.IsCancellationRequested)
        {
            throw new GoogleSheetsException("Não foi possível falar com o Google (rede ou tempo esgotado).", null, ex);
        }
    }
}

internal static class ApiExceptionExtensions
{
    public static bool IsSuccessStatusCode(this ApiException ex) => (int)ex.StatusCode is >= 200 and < 300;
}
