using CrmApp.Application.Common;
using CrmApp.Application.Features.Dashboard;
using CrmApp.Domain.Entities;
using static CrmApp.UnitTests.TestData;

namespace CrmApp.UnitTests.Application;

/// <summary>
/// Consultas do Dashboard (<c>dashboardDaily</c>, <c>brokerDaily</c>, <c>brokerStats</c>): dia de Brasília, contagens e
/// filtros de equipe/corretor/período. Os números são abertos: todos os cargos veem todas as equipes (competitividade).
/// </summary>
public class DashboardQueriesTests : ReportQueryTestBase
{
    private static readonly DateOnly Day9 = new(2026, 12, 9);
    private static readonly DateOnly Day10 = new(2026, 12, 10);

    private Task<IReadOnlyList<DashboardDailyDto>> Daily(AccessContext access, DateOnly? from = null, DateOnly? to = null,
        string? managerId = null, string? brokerId = null) =>
        new DashboardQueryHandlers(Read, As(access))
            .Handle(new GetDashboardDailyQuery(from, to, managerId, brokerId), CancellationToken.None);

    private Task<IReadOnlyList<BrokerDailyDto>> BrokerDaily(AccessContext access, DateOnly? from = null,
        DateOnly? to = null, string? brokerId = null) =>
        new DashboardQueryHandlers(Read, As(access))
            .Handle(new GetBrokerDailyQuery(from, to, brokerId), CancellationToken.None);

    /// <summary>Um de cada cargo: regional, gerente da equipe 9, gerente da equipe 15 e corretor.</summary>
    public static TheoryData<string> Roles => new() { "regional", "gerente-9", "gerente-15", "corretor" };

    private static AccessContext Role(string role) => role switch
    {
        "regional" => Regional,
        "gerente-9" => Manager9,
        "gerente-15" => Manager15,
        _ => BrokerArthur,
    };

    private Task<IReadOnlyList<BrokerStatsDto>> Stats(AccessContext access) =>
        new DashboardQueryHandlers(Read, As(access)).Handle(new GetBrokerStatsQuery(), CancellationToken.None);

    /// <summary>
    /// L1 (Arthur, equipe 9, quente, Meta ADS) entra dia 9 e vai para Tentativa de Contato dia 10.
    /// L2 (Laura, equipe 9, frio, Indicação) entra dia 10 às 23:30 de Brasília.
    /// L3 (Vitor, equipe 15, quente, Meta ADS) entra dia 10 e é vendido no mesmo dia.
    /// L4 (sem corretor, equipe 9, morno, Site Forja) entra dia 10 01:00 UTC, que ainda é dia 9 em Brasília.
    /// </summary>
    private void SeedTwoTeams()
    {
        AddLead("L1", Arthur, Team9, At(9));
        AddEvent("L1", LeadEvent.Entered, null, "encaminhar", Arthur, At(9));
        AddEvent("L1", LeadEvent.Received, "encaminhar", "encaminhar", Arthur, At(9, 11));
        AddEvent("L1", LeadEvent.StageChanged, "encaminhar", "tentativa-contato", Arthur, At(10));

        AddLead("L2", Laura, Team9, At(10, 23, 30), temperature: "frio", originId: "indicacao");
        AddEvent("L2", LeadEvent.Entered, null, "encaminhar", Laura, At(10, 23, 30));

        AddLead("L3", Vitor, Team15, At(10, 9));
        AddEvent("L3", LeadEvent.Entered, null, "encaminhar", Vitor, At(10, 9));
        AddEvent("L3", LeadEvent.StageChanged, "encaminhar", "venda-concluida", Vitor, At(10, 11));

        var lateNightUtc = new DateTimeOffset(2026, 12, 10, 1, 0, 0, TimeSpan.Zero);
        AddLead("L4", null, Team9, lateNightUtc, stageId: "encaminhar", temperature: "morno", originId: "site-forja");
        AddEvent("L4", LeadEvent.Entered, null, "encaminhar", null, lateNightUtc);
    }

    // ---------- dashboardDaily ----------

    [Fact]
    public async Task Diario_conta_leads_quentes_origens_e_passagens_por_dia_de_Brasilia()
    {
        SeedTwoTeams();

        var days = await Daily(Regional);

        Assert.Equal([Day9, Day10], days.Select(d => d.Date));
        var day9 = days[0];
        Assert.Equal("2026-12-09", day9.Id);
        Assert.Equal(2, day9.LeadsReceived);
        Assert.Equal(1, day9.HotLeads);
        Assert.Equal(new Dictionary<string, int> { ["meta-ads"] = 1, ["site-forja"] = 1 }, day9.OriginLeads);
        // Entrada conta como passagem; "recebido" não.
        Assert.Equal(new Dictionary<string, int> { ["encaminhar"] = 2 }, day9.StagePassages);

        var day10 = days[1];
        Assert.Equal(2, day10.LeadsReceived);
        Assert.Equal(1, day10.HotLeads);
        Assert.Equal(new Dictionary<string, int> { ["indicacao"] = 1, ["meta-ads"] = 1 }, day10.OriginLeads);
        Assert.Equal(new Dictionary<string, int>
        {
            ["encaminhar"] = 2, ["tentativa-contato"] = 1, ["venda-concluida"] = 1,
        }, day10.StagePassages);
    }

    [Fact]
    public async Task Diario_sem_leads_vem_vazio()
    {
        Assert.Empty(await Daily(Regional));
    }

    [Fact]
    public async Task Diario_respeita_o_periodo_com_os_limites_inclusos()
    {
        SeedTwoTeams();

        Assert.Equal([Day10], (await Daily(Regional, from: Day10, to: Day10)).Select(d => d.Date));
        Assert.Equal([Day9], (await Daily(Regional, to: Day9)).Select(d => d.Date));
        Assert.Empty(await Daily(Regional, from: new DateOnly(2026, 12, 11)));
    }

    [Theory]
    [MemberData(nameof(Roles))]
    public async Task Todos_os_cargos_veem_todas_as_equipes(string role)
    {
        SeedTwoTeams();

        var days = await Daily(Role(role));

        Assert.Equal([2, 2], days.Select(d => d.LeadsReceived));
        Assert.Equal(1, days.Single(d => d.Date == Day10).StagePassages["venda-concluida"]);
    }

    [Theory]
    [MemberData(nameof(Roles))]
    public async Task Todos_os_cargos_filtram_por_qualquer_equipe(string role)
    {
        SeedTwoTeams();

        var team15 = await Daily(Role(role), managerId: Team15);

        var day = Assert.Single(team15);
        Assert.Equal(Day10, day.Date);
        Assert.Equal(1, day.LeadsReceived);
        Assert.Equal(new Dictionary<string, int> { ["encaminhar"] = 1, ["venda-concluida"] = 1 }, day.StagePassages);
        Assert.Equal(3, (await Daily(Role(role), managerId: Team9)).Sum(d => d.LeadsReceived));
    }

    [Fact]
    public async Task Filtro_de_corretor_conta_os_leads_dele_e_mostra_dia_so_com_passagens()
    {
        SeedTwoTeams();

        var days = await Daily(Regional, brokerId: Arthur);

        Assert.Equal(1, days.Single(d => d.Date == Day9).LeadsReceived);
        var day10 = days.Single(d => d.Date == Day10);
        Assert.Equal(0, day10.LeadsReceived);
        Assert.Equal(new Dictionary<string, int> { ["tentativa-contato"] = 1 }, day10.StagePassages);
    }

    [Fact]
    public async Task Filtro_de_equipe_e_corretor_combinados()
    {
        SeedTwoTeams();

        Assert.Empty(await Daily(Regional, managerId: Team15, brokerId: Arthur));
        Assert.Single(await Daily(Regional, managerId: Team15, brokerId: Vitor));
    }

    [Fact]
    public async Task Corretor_filtra_os_numeros_de_um_colega_de_outra_equipe()
    {
        SeedTwoTeams();

        var vitor = Assert.Single(await Daily(BrokerArthur, brokerId: Vitor));
        Assert.Equal(1, vitor.LeadsReceived);
    }

    // ---------- brokerDaily ----------

    [Fact]
    public async Task Por_corretor_oferta_aceita_conta_uma_vez_e_entrada_sem_corretor_nao_conta()
    {
        AddLead("L1", Arthur, Team9, At(10, 8));
        AddEvent("L1", LeadEvent.Entered, null, "encaminhar", null, At(10, 8));
        AddEvent("L1", LeadEvent.Offered, "encaminhar", "encaminhar", Arthur, At(10, 8));
        AddEvent("L1", LeadEvent.Received, "encaminhar", "encaminhar", Arthur, At(10, 9));
        AddEvent("L1", LeadEvent.StageChanged, "encaminhar", "tentativa-contato", Arthur, At(10, 9));

        var row = Assert.Single(await BrokerDaily(Regional));

        Assert.Equal("2026-12-10_arthur", row.Id);
        Assert.Equal(Arthur, row.BrokerId);
        Assert.Equal(1, row.LeadsReceived);
        Assert.Equal(new Dictionary<string, int> { ["tentativa-contato"] = 1 }, row.StagePassages);
    }

    [Fact]
    public async Task Por_corretor_separa_por_dia_e_corretor_em_ordem()
    {
        AddLead("A", Arthur, Team9, At(9));
        AddEvent("A", LeadEvent.Received, null, "encaminhar", Arthur, At(9));
        AddEvent("A", LeadEvent.StageChanged, "encaminhar", "retorno", Arthur, At(10));
        AddLead("B", Laura, Team9, At(9));
        AddEvent("B", LeadEvent.Received, null, "encaminhar", Laura, At(9));

        var rows = await BrokerDaily(Regional);

        Assert.Equal(["2026-12-09_arthur", "2026-12-09_laura", "2026-12-10_arthur"], rows.Select(r => r.Id));
        Assert.Equal(0, rows[2].LeadsReceived);
    }

    [Theory]
    [MemberData(nameof(Roles))]
    public async Task Por_corretor_todos_veem_todos_os_corretores_e_as_ofertas(string role)
    {
        AddLead("O1", null, Team9, At(10), stageId: "encaminhar", configure: l => l.Offer(Arthur, At(10)));
        AddEvent("O1", LeadEvent.Offered, "encaminhar", "encaminhar", Arthur, At(10));
        AddLead("B", Laura, Team9, At(9));
        AddEvent("B", LeadEvent.Received, null, "encaminhar", Laura, At(9));
        AddLead("V", Vitor, Team15, At(10));
        AddEvent("V", LeadEvent.Received, null, "encaminhar", Vitor, At(10));

        var rows = await BrokerDaily(Role(role));

        Assert.Equal([Laura, Arthur, Vitor], rows.Select(r => r.BrokerId));
        Assert.All(rows, r => Assert.Equal(1, r.LeadsReceived));
    }

    [Fact]
    public async Task Por_corretor_filtra_corretor_e_periodo()
    {
        AddLead("A", Arthur, Team9, At(9));
        AddEvent("A", LeadEvent.Received, null, "encaminhar", Arthur, At(9));
        AddLead("B", Laura, Team9, At(10));
        AddEvent("B", LeadEvent.Received, null, "encaminhar", Laura, At(10));

        Assert.Equal([Laura], (await BrokerDaily(BrokerArthur, brokerId: Laura)).Select(r => r.BrokerId));
        Assert.Equal([Laura], (await BrokerDaily(Manager15, from: Day10)).Select(r => r.BrokerId));
        Assert.Equal([Arthur], (await BrokerDaily(Manager15, to: Day9)).Select(r => r.BrokerId));
        Assert.Empty(await BrokerDaily(Regional, brokerId: Vitor));
    }

    // ---------- brokerStats ----------

    [Fact]
    public async Task Indicadores_por_corretor_ativos_quentes_e_vendas()
    {
        AddLead("a1", Arthur, Team9, At(1), temperature: "quente");
        AddLead("a2", Arthur, Team9, At(1), temperature: "frio");
        AddLead("a3", Arthur, Team9, At(1), stageId: "venda-concluida", temperature: "quente");
        AddLead("a4", Arthur, Team9, At(1), stageId: "lead-perdido", temperature: "quente");
        AddLead("l1", Laura, Team9, At(1), temperature: "morno");
        AddLead("v1", Vitor, Team15, At(1));
        AddLead("sem", null, Team9, At(1), stageId: "encaminhar");

        var stats = await Stats(Regional);

        Assert.Equal([Arthur, Laura, Vitor], stats.Select(s => s.Id));
        Assert.Equal(new BrokerStatsDto(Arthur, ActiveLeads: 2, HotLeads: 1, Closings: 1), stats[0]);
        Assert.Equal(new BrokerStatsDto(Laura, 1, 0, 0), stats[1]);
        // Aberto: todos os cargos veem os mesmos indicadores.
        Assert.Equal(stats, await Stats(Manager15));
        Assert.Equal(stats, await Stats(BrokerArthur));
    }
}
