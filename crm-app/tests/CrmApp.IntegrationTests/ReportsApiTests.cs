using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using CrmApp.Domain.Entities;
using CrmApp.Infrastructure.Persistence;
using CrmApp.IntegrationTests.Infrastructure;
using Microsoft.Extensions.DependencyInjection;

namespace CrmApp.IntegrationTests;

/// <summary>
/// Cenário dos testes de Dashboard e Relatórios, montado uma vez pela própria API (os eventos do funil saem do fluxo real):
/// a gerente da equipe 9 cadastra R1 (Arthur, quente, Meta ADS) e R2 (Laura, frio, Indicação); a da equipe 15 cadastra
/// R3 (Vitor, quente, Meta ADS); Arthur inicia o atendimento de R1. Há uma venda de cada corretor.
/// </summary>
public sealed class ReportsScenario : IAsyncLifetime
{
    public CrmApiFactory Factory { get; } = new();
    public string R1 { get; private set; } = "";
    public string R2 { get; private set; } = "";
    public string R3 { get; private set; } = "";
    public static string Today => CrmApiFactory.Today.ToString("yyyy-MM-dd");

    public async Task InitializeAsync()
    {
        await Factory.InitializeAsync();
        var manager = await Factory.LoginAsync(DevLogins.Manager);
        var otherManager = await Factory.LoginAsync(DevLogins.OtherManager);
        var broker = await Factory.LoginAsync(DevLogins.Broker);

        R1 = await CreateAsync(manager, "R1", DevLogins.BrokerId, "quente", "meta-ads");
        R2 = await CreateAsync(manager, "R2", DevLogins.ManagerBrokerId, "frio", "indicacao");
        R3 = await CreateAsync(otherManager, "R3", DevLogins.OtherBrokerId, "quente", "meta-ads");
        await (await broker.PostAsync($"/api/leads/{R1}/accept", null)).ReadJsonAsync(HttpStatusCode.OK);

        await Factory.WithScopeAsync(async sp =>
        {
            var db = sp.GetRequiredService<CrmDbContext>();
            db.Sales.AddRange(
                new Sale("venda-arthur", DevLogins.BrokerId, "Cliente A", 500_000, CrmApiFactory.Today.AddDays(-2)),
                new Sale("venda-laura", DevLogins.ManagerBrokerId, "Cliente L", 300_000, CrmApiFactory.Today),
                new Sale("venda-vitor", DevLogins.OtherBrokerId, "Cliente V", 900_000, CrmApiFactory.Today.AddDays(-1)));
            var due = DateOnly.FromDateTime(CrmApiFactory.Today.DateTime);
            db.DailyQueue.AddRange(
                new QueueItem("fila-arthur", "tarefa", DevLogins.BrokerId, "Cliente A", null, "retorno", due, null, null),
                new QueueItem("fila-vitor", "tarefa", DevLogins.OtherBrokerId, "Cliente V", null, "retorno", due, null, null));
            db.Interactions.AddRange(
                new Interaction("contato-arthur", "fila-arthur", DevLogins.BrokerId, "lead", CrmApiFactory.Today),
                new Interaction("contato-vitor", "fila-vitor", DevLogins.OtherBrokerId, "lead", CrmApiFactory.Today));
            return await db.SaveChangesAsync();
        });
    }

    private static async Task<string> CreateAsync(HttpClient client, string name, string brokerId, string temperature,
        string originId)
    {
        var lead = await (await client.PostAsJsonAsync("/api/leads", new
        {
            stageId = "encaminhar",
            name,
            temperature,
            awareness = "NC1",
            primaryPhone = $"(31) 9{Random.Shared.Next(1000, 9999)}-{Random.Shared.Next(1000, 9999)}",
            originId,
            brokerId,
        })).ReadJsonAsync(HttpStatusCode.Created);
        return lead.Str("id");
    }

    public async Task DisposeAsync() => await Factory.DisposeAsync();
}

/// <summary>
/// Rotas do Dashboard e dos Relatórios de ponta a ponta (HTTP + JWT + CQRS + EF): números e filtros de equipe, corretor,
/// origem, etapa e período. Os dados são abertos: todos os cargos veem todas as equipes (competitividade).
/// </summary>
public class ReportsApiTests(ReportsScenario scenario) : IClassFixture<ReportsScenario>
{
    private CrmApiFactory Factory => scenario.Factory;
    private static readonly string Today = ReportsScenario.Today;

    private async Task<JsonElement> GetAsync(string login, string path, HttpStatusCode expected = HttpStatusCode.OK) =>
        await (await (await Factory.LoginAsync(login)).GetAsync(path)).ReadJsonAsync(expected);

    private static List<string> Ids(JsonElement array, string property = "id") =>
        array.EnumerateArray().Select(e => e.Str(property)).ToList();

    private static int Sum(JsonElement days, string property) =>
        days.EnumerateArray().Sum(d => d.GetProperty(property).GetInt32());

    /// <summary>Um login de cada cargo.</summary>
    public static TheoryData<string> Logins => new()
    {
        DevLogins.Regional, DevLogins.Manager, DevLogins.OtherManager, DevLogins.Broker,
    };

    private static Dictionary<string, int> Map(JsonElement element) =>
        element.EnumerateObject().ToDictionary(p => p.Name, p => p.Value.GetInt32());

    [Theory]
    [InlineData("/api/dashboardDaily")]
    [InlineData("/api/brokerDaily")]
    [InlineData("/api/brokerStats")]
    [InlineData("/api/leadsReceived")]
    [InlineData("/api/leadHistory")]
    [InlineData("/api/sales")]
    [InlineData("/api/teams")]
    [InlineData("/api/dailyQueue")]
    [InlineData("/api/interactions")]
    public async Task Rotas_sem_login_respondem_401(string path)
    {
        var response = await Factory.CreateClient().GetAsync(path);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    // ---------- leadsReceived ----------

    [Fact]
    public async Task LeadsReceived_so_para_quem_ve_todas_as_equipes()
    {
        var result = await GetAsync(DevLogins.Regional, "/api/leadsReceived");

        var today = result.GetProperty("days").EnumerateArray().Where(d => d.Str("date") == Today);
        Assert.Equal(3, today.Sum(d => d.GetProperty("count").GetInt32()));
        await GetAsync(DevLogins.Manager, "/api/leadsReceived", HttpStatusCode.Forbidden);
        await GetAsync(DevLogins.Broker, "/api/leadsReceived", HttpStatusCode.Forbidden);
    }

    // ---------- dashboardDaily ----------

    [Fact]
    public async Task DashboardDaily_regional_ve_o_dia_inteiro_de_todas_as_equipes()
    {
        var days = await GetAsync(DevLogins.Regional, $"/api/dashboardDaily?from={Today}&to={Today}");

        var day = Assert.Single(days.EnumerateArray());
        Assert.Equal(Today, day.Str("date"));
        Assert.Equal(3, day.GetProperty("leadsReceived").GetInt32());
        Assert.Equal(2, day.GetProperty("hotLeads").GetInt32());
        Assert.Equal(new Dictionary<string, int> { ["meta-ads"] = 2, ["indicacao"] = 1 }, Map(day.GetProperty("originLeads")));
        var passages = Map(day.GetProperty("stagePassages"));
        Assert.Equal(3, passages["encaminhar"]);
        Assert.Equal(1, passages["tentativa-contato"]);
    }

    [Theory]
    [InlineData(DevLogins.ManagerTeam, null, 2)]
    [InlineData(DevLogins.OtherTeam, null, 1)]
    [InlineData(null, DevLogins.BrokerId, 1)]
    [InlineData(DevLogins.ManagerTeam, DevLogins.ManagerBrokerId, 1)]
    [InlineData(DevLogins.OtherTeam, DevLogins.BrokerId, 0)]
    public async Task DashboardDaily_filtros_de_equipe_e_corretor(string? managerId, string? brokerId, int expected)
    {
        var query = $"/api/dashboardDaily?from={Today}&to={Today}" +
                    (managerId is null ? "" : $"&managerId={managerId}") +
                    (brokerId is null ? "" : $"&brokerId={brokerId}");

        Assert.Equal(expected, Sum(await GetAsync(DevLogins.Regional, query), "leadsReceived"));
    }

    [Fact]
    public async Task DashboardDaily_periodo_sem_movimento_vem_vazio()
    {
        Assert.Empty((await GetAsync(DevLogins.Regional, "/api/dashboardDaily?from=2026-11-01&to=2026-11-30")).EnumerateArray());
    }

    [Theory]
    [MemberData(nameof(Logins))]
    public async Task DashboardDaily_todos_os_cargos_veem_todas_as_equipes_e_filtram_qualquer_uma(string login)
    {
        Assert.Equal(3, Sum(await GetAsync(login, "/api/dashboardDaily"), "leadsReceived"));
        Assert.Equal(1, Sum(await GetAsync(login, $"/api/dashboardDaily?managerId={DevLogins.OtherTeam}"), "leadsReceived"));
        Assert.Equal(2, Sum(await GetAsync(login, $"/api/dashboardDaily?managerId={DevLogins.ManagerTeam}"), "leadsReceived"));
        Assert.Equal(1, Sum(await GetAsync(login, $"/api/dashboardDaily?brokerId={DevLogins.OtherBrokerId}"), "leadsReceived"));
    }

    // ---------- brokerDaily ----------

    [Fact]
    public async Task BrokerDaily_um_registro_por_corretor_com_os_leads_recebidos_e_as_passagens()
    {
        var rows = await GetAsync(DevLogins.Regional, $"/api/brokerDaily?from={Today}&to={Today}");

        Assert.Equal(
            [DevLogins.BrokerId, DevLogins.ManagerBrokerId, DevLogins.OtherBrokerId],
            Ids(rows, "brokerId").Order());
        Assert.All(rows.EnumerateArray(), r => Assert.Equal(1, r.GetProperty("leadsReceived").GetInt32()));
        var arthur = rows.EnumerateArray().Single(r => r.Str("brokerId") == DevLogins.BrokerId);
        Assert.Equal(1, Map(arthur.GetProperty("stagePassages"))["tentativa-contato"]);
    }

    [Theory]
    [MemberData(nameof(Logins))]
    public async Task BrokerDaily_todos_os_cargos_veem_todos_os_corretores_e_filtram_um(string login)
    {
        Assert.Equal(
            [DevLogins.BrokerId, DevLogins.ManagerBrokerId, DevLogins.OtherBrokerId],
            Ids(await GetAsync(login, "/api/brokerDaily"), "brokerId").Order());
        Assert.Equal(
            [DevLogins.OtherBrokerId],
            Ids(await GetAsync(login, $"/api/brokerDaily?brokerId={DevLogins.OtherBrokerId}"), "brokerId"));
    }

    // ---------- brokerStats ----------

    [Fact]
    public async Task BrokerStats_ativos_e_quentes_por_corretor_iguais_para_todos_os_cargos()
    {
        var all = await GetAsync(DevLogins.Regional, "/api/brokerStats");
        var arthur = all.EnumerateArray().Single(s => s.Str("id") == DevLogins.BrokerId);
        Assert.Equal(1, arthur.GetProperty("activeLeads").GetInt32());
        Assert.Equal(1, arthur.GetProperty("hotLeads").GetInt32());
        Assert.Equal(0, arthur.GetProperty("closings").GetInt32());
        Assert.Contains(DevLogins.OtherBrokerId, Ids(all));

        Assert.Equal(Ids(all), Ids(await GetAsync(DevLogins.Manager, "/api/brokerStats")));
        Assert.Equal(Ids(all), Ids(await GetAsync(DevLogins.Broker, "/api/brokerStats")));
    }

    // ---------- leadHistory ----------

    [Fact]
    public async Task LeadHistory_traz_a_equipe_do_lead_e_os_marcos_do_atendimento()
    {
        var history = await GetAsync(DevLogins.Regional, "/api/leadHistory");

        Assert.Equal([scenario.R1, scenario.R2, scenario.R3], Ids(history));
        var r1 = history[0];
        Assert.Equal(DevLogins.ManagerTeam, r1.Str("managerId"));
        Assert.Equal("tentativa-contato", r1.Str("stageId"));
        Assert.Equal(JsonValueKind.String, r1.GetProperty("firstContactAt").ValueKind);
        Assert.Equal(JsonValueKind.Null, history[1].GetProperty("firstContactAt").ValueKind);
        Assert.Equal(DevLogins.OtherTeam, history[2].Str("managerId"));
    }

    [Theory]
    [MemberData(nameof(Logins))]
    public async Task LeadHistory_todos_os_cargos_veem_os_leads_de_todas_as_equipes(string login)
    {
        var history = await GetAsync(login, "/api/leadHistory");

        Assert.Equal([scenario.R1, scenario.R2, scenario.R3], Ids(history));
        // Nome e telefone aparecem para todo mundo.
        Assert.All(history.EnumerateArray(), l =>
        {
            Assert.False(string.IsNullOrWhiteSpace(l.Str("name")));
            Assert.False(string.IsNullOrWhiteSpace(l.Str("phone")));
        });
    }

    [Fact]
    public async Task LeadHistory_filtros_de_corretor_origem_etapa_e_data()
    {
        Assert.Equal([scenario.R3], Ids(await GetAsync(DevLogins.Regional, $"/api/leadHistory?brokerId={DevLogins.OtherBrokerId}")));
        Assert.Equal([scenario.R2], Ids(await GetAsync(DevLogins.Regional, "/api/leadHistory?originId=indicacao")));
        Assert.Equal([scenario.R1], Ids(await GetAsync(DevLogins.Regional, "/api/leadHistory?stageId=tentativa-contato")));
        Assert.Empty((await GetAsync(DevLogins.Regional, "/api/leadHistory?createdFrom=2026-12-11T00:00:00-03:00")).EnumerateArray());
        Assert.Equal(3, (await GetAsync(DevLogins.Regional, "/api/leadHistory?createdFrom=2026-12-10T00:00:00-03:00&createdTo=2026-12-10T23:59:59-03:00")).GetArrayLength());
        // Gerente e corretor filtram corretor de outra equipe.
        Assert.Equal([scenario.R3], Ids(await GetAsync(DevLogins.Manager, $"/api/leadHistory?brokerId={DevLogins.OtherBrokerId}")));
        Assert.Equal([scenario.R3], Ids(await GetAsync(DevLogins.Broker, $"/api/leadHistory?managerId=x&brokerId={DevLogins.OtherBrokerId}")));
    }

    // ---------- sales ----------

    [Theory]
    [MemberData(nameof(Logins))]
    public async Task Sales_todos_os_cargos_veem_as_vendas_de_todos_com_o_cliente(string login)
    {
        var sales = await GetAsync(login, "/api/sales");

        Assert.Equal(["venda-laura", "venda-vitor", "venda-arthur"], Ids(sales));
        Assert.Equal("Cliente V", sales[1].Str("leadName"));
    }

    [Fact]
    public async Task Sales_filtros_de_corretor_e_periodo()
    {
        Assert.Equal(["venda-vitor"], Ids(await GetAsync(DevLogins.Regional, $"/api/sales?brokerId={DevLogins.OtherBrokerId}")));
        Assert.Equal(
            ["venda-laura"],
            Ids(await GetAsync(DevLogins.Regional, "/api/sales?from=2026-12-10T00:00:00-03:00")));
        Assert.Equal(["venda-vitor"], Ids(await GetAsync(DevLogins.Broker, $"/api/sales?brokerId={DevLogins.OtherBrokerId}")));
    }

    // ---------- teams ----------

    [Theory]
    [MemberData(nameof(Logins))]
    public async Task Teams_todos_os_cargos_listam_as_equipes_para_o_filtro(string login)
    {
        var teams = Ids(await GetAsync(login, "/api/teams"));

        Assert.Contains(DevLogins.ManagerTeam, teams);
        Assert.Contains(DevLogins.OtherTeam, teams);
    }

    // ---------- dailyQueue e interactions (Performance do Dia) ----------

    [Theory]
    [MemberData(nameof(Logins))]
    public async Task Fila_e_interacoes_abertas_para_leitura_de_todas_as_equipes(string login)
    {
        Assert.Equal(["fila-arthur", "fila-vitor"], Ids(await GetAsync(login, "/api/dailyQueue")).Order());
        Assert.Equal(["contato-arthur", "contato-vitor"], Ids(await GetAsync(login, "/api/interactions")).Order());
    }
}
