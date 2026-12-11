using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using CrmApp.IntegrationTests.Infrastructure;
using Microsoft.AspNetCore.Hosting;

namespace CrmApp.IntegrationTests;

/// <summary>
/// Proteções do login e da sessão: bloqueio do e-mail depois de senhas erradas, limite de logins por IP, troca de senha
/// obrigatória para senha definida por outra pessoa e o fim das outras sessões ao trocar a senha.
/// </summary>
public class SecurityTests(CrmApiFactory factory) : IClassFixture<CrmApiFactory>
{
    private const string LoginPath = "/api/auth/login";

    [Fact]
    public async Task Cinco_senhas_erradas_bloqueiam_o_email_por_15_minutos_mesmo_com_a_senha_certa()
    {
        var client = factory.CreateClient();
        for (var i = 0; i < 5; i++)
        {
            var wrong = await client.PostAsJsonAsync(LoginPath, new { email = DevLogins.OtherManager, password = "senha-errada" });
            Assert.Equal(HttpStatusCode.Unauthorized, wrong.StatusCode);
        }

        var blocked = await client.PostAsJsonAsync(LoginPath, new { email = DevLogins.OtherManager, password = DevLogins.Password });
        var problem = await blocked.ReadJsonAsync(HttpStatusCode.TooManyRequests);
        Assert.Contains("Muitas tentativas", problem.Str("detail"));
        Assert.True(blocked.Headers.RetryAfter?.Delta > TimeSpan.Zero);

        // Outro e-mail continua entrando normalmente.
        var other = await client.PostAsJsonAsync(LoginPath, new { email = DevLogins.Regional, password = DevLogins.Password });
        Assert.Equal(HttpStatusCode.OK, other.StatusCode);

        factory.Clock.Advance(TimeSpan.FromMinutes(15));
        var afterLockout = await client.PostAsJsonAsync(LoginPath, new { email = DevLogins.OtherManager, password = DevLogins.Password });
        Assert.Equal(HttpStatusCode.OK, afterLockout.StatusCode);
    }

    [Fact]
    public async Task Email_inexistente_tambem_e_bloqueado_para_nao_revelar_quem_tem_login()
    {
        var client = factory.CreateClient();
        HttpResponseMessage last = null!;
        for (var i = 0; i < 6; i++)
            last = await client.PostAsJsonAsync(LoginPath, new { email = "ninguem@mvpcrm.dev", password = "qualquer-senha" });

        Assert.Equal(HttpStatusCode.TooManyRequests, last.StatusCode);
    }

    [Fact]
    public async Task Limite_de_logins_por_ip_responde_429_e_nao_afeta_outro_ip()
    {
        await using var limited = factory.WithWebHostBuilder(b => b.UseSetting("Security:LoginRateLimit:PermitPerMinute", "3"));
        var client = limited.CreateClient();

        for (var i = 0; i < 3; i++)
            Assert.Equal(HttpStatusCode.OK, (await LoginFromIpAsync(client, "203.0.113.10")).StatusCode);

        var blocked = await LoginFromIpAsync(client, "203.0.113.10");
        var problem = await blocked.ReadJsonAsync(HttpStatusCode.TooManyRequests);
        Assert.Contains("Muitas tentativas", problem.Str("detail"));
        Assert.NotNull(blocked.Headers.RetryAfter);

        Assert.Equal(HttpStatusCode.OK, (await LoginFromIpAsync(client, "198.51.100.20")).StatusCode);
    }

    [Fact]
    public async Task Membro_cadastrado_pela_gerencia_precisa_trocar_a_senha_e_a_troca_encerra_o_token_antigo()
    {
        const string email = "novo.corretor@mvpcrm.dev";
        const string initialPassword = "SenhaInicial@1";
        var manager = await factory.LoginAsync(DevLogins.Manager);
        await (await manager.PostAsJsonAsync("/api/accounts",
                new { name = "Novo Corretor", email, role = "corretor", status = "ativo", password = initialPassword }))
            .ReadJsonAsync(HttpStatusCode.Created);

        var login = await (await factory.CreateClient().PostAsJsonAsync(LoginPath, new { email, password = initialPassword }))
            .ReadJsonAsync(HttpStatusCode.OK);
        Assert.True(login.GetProperty("user").GetProperty("mustChangePassword").GetBoolean());
        var userId = login.GetProperty("user").Str("id");
        var oldClient = ClientWithToken(login.Str("accessToken"));

        // Antes da troca: só "quem sou eu" e a própria troca de senha respondem.
        var blocked = await (await oldClient.GetAsync("/api/leads")).ReadJsonAsync(HttpStatusCode.Forbidden);
        Assert.Equal("password-change-required", blocked.Str("code"));
        Assert.Equal(HttpStatusCode.OK, (await oldClient.GetAsync("/api/auth/me")).StatusCode);

        // A senha padrão de cadastro não vale como senha nova.
        var defaultPassword = await oldClient.PutAsJsonAsync($"/api/users/{userId}/password",
            new { currentPassword = initialPassword, newPassword = "Skip@Pass" });
        Assert.Equal(HttpStatusCode.BadRequest, defaultPassword.StatusCode);

        var changed = await (await oldClient.PutAsJsonAsync($"/api/users/{userId}/password",
                new { currentPassword = initialPassword, newPassword = "MinhaSenhaNova@2026" }))
            .ReadJsonAsync(HttpStatusCode.OK);
        Assert.False(changed.GetProperty("user").GetProperty("mustChangePassword").GetBoolean());

        // O token de antes da troca deixa de valer; o devolvido pela troca funciona.
        Assert.Equal(HttpStatusCode.Unauthorized, (await oldClient.GetAsync("/api/auth/me")).StatusCode);
        var newClient = ClientWithToken(changed.Str("accessToken"));
        Assert.Equal(HttpStatusCode.OK, (await newClient.GetAsync("/api/leads")).StatusCode);

        // E a senha antiga não entra mais.
        var oldPassword = await factory.CreateClient().PostAsJsonAsync(LoginPath, new { email, password = initialPassword });
        Assert.Equal(HttpStatusCode.Unauthorized, oldPassword.StatusCode);
    }

    [Fact]
    public async Task Token_sem_carimbo_de_seguranca_e_recusado()
    {
        // Token assinado com a chave certa, mas emitido antes do carimbo existir (sem a claim "sstamp").
        var handler = new Microsoft.IdentityModel.JsonWebTokens.JsonWebTokenHandler();
        var token = handler.CreateToken(new Microsoft.IdentityModel.Tokens.SecurityTokenDescriptor
        {
            Issuer = "crm-app",
            Audience = "crm-web",
            IssuedAt = CrmApiFactory.Today.UtcDateTime,
            NotBefore = CrmApiFactory.Today.UtcDateTime,
            Expires = CrmApiFactory.Today.AddHours(1).UtcDateTime,
            Claims = new Dictionary<string, object> { ["sub"] = "u-regional" },
            SigningCredentials = new Microsoft.IdentityModel.Tokens.SigningCredentials(
                new Microsoft.IdentityModel.Tokens.SymmetricSecurityKey(
                    System.Text.Encoding.UTF8.GetBytes("chave-dos-testes-de-integracao-com-mais-de-32-bytes")),
                Microsoft.IdentityModel.Tokens.SecurityAlgorithms.HmacSha256),
        });

        Assert.Equal(HttpStatusCode.Unauthorized, (await ClientWithToken(token).GetAsync("/api/auth/me")).StatusCode);
    }

    private static Task<HttpResponseMessage> LoginFromIpAsync(HttpClient client, string ip)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, LoginPath)
        {
            Content = JsonContent.Create(new { email = DevLogins.Regional, password = DevLogins.Password }),
        };
        request.Headers.Add("CF-Connecting-IP", ip);
        return client.SendAsync(request);
    }

    private HttpClient ClientWithToken(string token)
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }
}
