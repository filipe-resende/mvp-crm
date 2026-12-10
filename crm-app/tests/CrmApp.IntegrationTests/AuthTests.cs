using System.Net;
using System.Net.Http.Json;
using CrmApp.IntegrationTests.Infrastructure;

namespace CrmApp.IntegrationTests;

public class AuthTests(CrmApiFactory factory) : IClassFixture<CrmApiFactory>
{
    [Fact]
    public async Task Login_valido_devolve_token_e_o_acesso_da_conta()
    {
        var client = factory.CreateClient();

        var login = await (await client.PostAsJsonAsync("/api/auth/login",
                new { email = DevLogins.Manager, password = DevLogins.Password }))
            .ReadJsonAsync(HttpStatusCode.OK);

        Assert.False(string.IsNullOrWhiteSpace(login.Str("accessToken")));
        Assert.Equal("gerente", login.GetProperty("access").Str("role"));
        Assert.Equal(DevLogins.ManagerTeam, login.GetProperty("access").Str("teamId"));
    }

    [Fact]
    public async Task Senha_errada_responde_401()
    {
        var response = await factory.CreateClient().PostAsJsonAsync("/api/auth/login",
            new { email = DevLogins.Manager, password = "senha-errada" });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Rota_sem_token_responde_401()
    {
        var response = await factory.CreateClient().GetAsync("/api/leads");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
}
