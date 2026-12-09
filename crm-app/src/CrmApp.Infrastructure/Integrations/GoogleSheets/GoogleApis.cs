using System.Text.Json;
using System.Text.Json.Serialization;
using Refit;

namespace CrmApp.Infrastructure.Integrations.GoogleSheets;

/// <summary>Troca do JWT assinado pela service account por um token de acesso (base: <c>https://oauth2.googleapis.com</c>).</summary>
public interface IGoogleOAuthApi
{
    [Post("/token")]
    Task<GoogleTokenResponse> ExchangeJwtAsync(
        [Body(BodySerializationMethod.UrlEncoded)] Dictionary<string, string> form,
        CancellationToken cancellationToken);
}

/// <summary>Google Sheets API v4, somente leitura (base: <c>https://sheets.googleapis.com/v4</c>).</summary>
public interface IGoogleSheetsApi
{
    [Get("/spreadsheets/{sheetId}?fields=properties.title,sheets.properties.title")]
    Task<GoogleSpreadsheet> GetSpreadsheetAsync(
        string sheetId,
        [Authorize("Bearer")] string accessToken,
        CancellationToken cancellationToken);

    /// <summary>Valores de um intervalo em notação A1 (ex.: <c>'SBPE'!1:1</c>); o Refit codifica o intervalo na URL.</summary>
    [Get("/spreadsheets/{sheetId}/values/{range}")]
    Task<GoogleValueRange> GetValuesAsync(
        string sheetId,
        string range,
        [Authorize("Bearer")] string accessToken,
        CancellationToken cancellationToken);

    /// <summary>Vários intervalos numa chamada (um por aba); valores formatados como aparecem na planilha.</summary>
    [Get("/spreadsheets/{sheetId}/values:batchGet")]
    Task<GoogleBatchValueRanges> BatchGetValuesAsync(
        string sheetId,
        [Query(CollectionFormat.Multi)] IEnumerable<string> ranges,
        [Authorize("Bearer")] string accessToken,
        CancellationToken cancellationToken);
}

public sealed record GoogleBatchValueRanges(
    [property: JsonPropertyName("valueRanges")] List<GoogleValueRange>? ValueRanges);

public sealed record GoogleTokenResponse(
    [property: JsonPropertyName("access_token")] string? AccessToken,
    [property: JsonPropertyName("expires_in")] int ExpiresIn);

public sealed record GoogleSpreadsheet(
    [property: JsonPropertyName("properties")] GoogleTitle? Properties,
    [property: JsonPropertyName("sheets")] List<GoogleSheet>? Sheets);

public sealed record GoogleSheet([property: JsonPropertyName("properties")] GoogleTitle? Properties);

public sealed record GoogleTitle([property: JsonPropertyName("title")] string? Title);

public sealed record GoogleValueRange([property: JsonPropertyName("values")] List<List<JsonElement>>? Values);

/// <summary>
/// Metadados JSON gerados em compilação para os clientes Refit do Google (o Refit 18 não usa reflexão para JSON).
/// Todo tipo de resposta ou de corpo JSON novo precisa entrar aqui.
/// </summary>
[JsonSerializable(typeof(GoogleTokenResponse))]
[JsonSerializable(typeof(GoogleSpreadsheet))]
[JsonSerializable(typeof(GoogleValueRange))]
[JsonSerializable(typeof(GoogleBatchValueRanges))]
[JsonSerializable(typeof(Dictionary<string, string>))]
internal sealed partial class GoogleJsonContext : JsonSerializerContext;
