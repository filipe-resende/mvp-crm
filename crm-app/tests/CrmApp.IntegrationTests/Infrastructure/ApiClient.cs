using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace CrmApp.IntegrationTests.Infrastructure;

/// <summary>Logins de teste do db.json (senha demo1234) e os cadastros ligados a eles.</summary>
public static class DevLogins
{
    public const string Password = "demo1234";

    /// <summary>Gerente da equipe 9 (corretor: laura-muniz).</summary>
    public const string Manager = "gerente@mvpcrm.dev";
    public const string ManagerTeam = "9";
    /// <summary>Cadastro de corretor da gerente da equipe 9.</summary>
    public const string ManagerBrokerId = "laura-muniz";

    /// <summary>Gerente da equipe 15.</summary>
    public const string OtherManager = "gerente2@mvpcrm.dev";
    public const string OtherTeam = "15";

    /// <summary>Corretor da equipe 9.</summary>
    public const string Broker = "corretor@mvpcrm.dev";
    public const string BrokerId = "arthur-amaral";

    /// <summary>Corretor da equipe 15.</summary>
    public const string OtherBrokerId = "vitor-oliveira";

    public const string Regional = "regional@mvpcrm.dev";
}

/// <summary>Cliente HTTP já autenticado com o token de um login de teste.</summary>
public static class ApiClient
{
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static async Task<HttpClient> LoginAsync(this CrmApiFactory factory, string email)
    {
        var client = factory.CreateClient();
        var response = await client.PostAsJsonAsync("/api/auth/login", new { email, password = DevLogins.Password });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var login = await response.Content.ReadFromJsonAsync<JsonElement>(Json);
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", login.GetProperty("accessToken").GetString());
        return client;
    }

    public static async Task<JsonElement> ReadJsonAsync(this HttpResponseMessage response, HttpStatusCode expected)
    {
        var body = await response.Content.ReadAsStringAsync();
        Assert.True(response.StatusCode == expected, $"Esperado {(int)expected}, veio {(int)response.StatusCode}: {body}");
        return body.Length == 0 ? default : JsonDocument.Parse(body).RootElement.Clone();
    }

    public static string Str(this JsonElement element, string property) =>
        element.GetProperty(property).ValueKind == JsonValueKind.Null ? null! : element.GetProperty(property).GetString()!;
}
