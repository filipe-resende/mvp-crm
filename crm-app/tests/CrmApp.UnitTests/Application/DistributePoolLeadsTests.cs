using CrmApp.Application.Abstractions.Services;
using CrmApp.Application.Features.LeadDistribution;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using CrmApp.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;
using static CrmApp.UnitTests.TestData;

namespace CrmApp.UnitTests.Application;

/// <summary>
/// Roleta automática: uma oferta por vez; o corretor para de receber com 3 leads em "Lead Recebido". O gerente na
/// roleta não tem esse limite. A Roleta Geral (sem equipe) só oferece a gerentes. Roda o handler de verdade, com o
/// UnitOfWork e um banco em memória.
/// </summary>
public class DistributePoolLeadsTests : IDisposable
{
    /// <summary>Equipe da roleta do dia dos testes (e dos leads da fila).</summary>
    private const string Team = "equipe";

    private readonly CrmDbContext _db;
    private readonly FakeTimeProvider _clock = new(At(13, 10));

    public DistributePoolLeadsTests()
    {
        _clock.SetLocalTimeZone(TimeZoneInfo.CreateCustomTimeZone("Brasilia", Brasilia, "Brasilia", "Brasilia"));
        _db = new CrmDbContext(new DbContextOptionsBuilder<CrmDbContext>()
            .UseInMemoryDatabase($"roulette-{Guid.NewGuid()}").Options);
        _db.Stages.Add(new Stage("encaminhar", 1, "Encaminhar", 1, "neutral", false));
        _db.Origins.Add(new Origin("meta-ads", "Meta ADS", 1));
        _db.Brokers.Add(new Broker("ana", "Ana Lima", "Ana"));
        _db.RouletteDays.Add(new RouletteDay("dia", Today, ["ana"], 0, 0, At(13, 8), managerId: Team));
        _db.SaveChanges();
    }

    private static DateOnly Today => DateOnly.FromDateTime(At(13).DateTime);

    /// <summary>Lead na fila; com <paramref name="team"/> nulo, sem equipe (só a Roleta Geral o distribui).</summary>
    private static Lead PoolLead(string id, DateTimeOffset createdAt, string? team = Team)
    {
        var lead = NewLead(id, createdAt: createdAt);
        lead.AssignTeam(team);
        return lead;
    }

    public void Dispose()
    {
        _db.Dispose();
        GC.SuppressFinalize(this);
    }

    private async Task<int> RunAsync()
    {
        var handler = new DistributePoolLeadsCommandHandler(new UnitOfWork(_db, _clock), _clock);
        var offered = await handler.Handle(new DistributePoolLeadsCommand(), CancellationToken.None);
        _db.ChangeTracker.Clear();
        return offered;
    }

    private void AddPoolLeads(int count)
    {
        for (var i = 1; i <= count; i++) _db.Leads.Add(PoolLead($"lead-{i}", At(13, 0, i)));
        _db.SaveChanges();
    }

    /// <summary>Leads encaminhados à mão para a Ana, ainda em "Lead Recebido".</summary>
    private void AddReceived(int count)
    {
        for (var i = 1; i <= count; i++) _db.Leads.Add(NewLead($"recebido-{i}", brokerId: "ana", createdAt: At(12)));
        _db.SaveChanges();
    }

    private void AddManagerAccount()
    {
        _db.Accounts.Add(new Account("gerente-ana", "Ana Lima", null, Catalogs.ManagerRole, "ativo", null, null,
            At(1), "ana", null, null));
        _db.SaveChanges();
    }

    private async Task ExpireOffersAsync()
    {
        _clock.Advance(TimeSpan.FromMinutes(1));
        await new ExpireLeadOffersCommandHandler(new UnitOfWork(_db, _clock), _clock)
            .Handle(new ExpireLeadOffersCommand(), CancellationToken.None);
        _db.ChangeTracker.Clear();
    }

    private int OpenOffers() => _db.Leads.AsNoTracking().Count(l => l.OfferedToBrokerId == "ana");

    [Fact]
    public async Task Corretor_recebe_uma_oferta_por_vez()
    {
        AddPoolLeads(5);

        Assert.Equal(1, await RunAsync());
        Assert.Equal("ana", _db.Leads.AsNoTracking().Single(l => l.Id == "lead-1").OfferedToBrokerId);
        // Com a oferta aberta, a próxima rodada espera.
        Assert.Equal(0, await RunAsync());
    }

    [Fact]
    public async Task Corretor_recebe_a_proxima_ao_iniciar_o_atendimento()
    {
        AddPoolLeads(5);
        await RunAsync();

        var lead = _db.Leads.Single(l => l.Id == "lead-1");
        lead.AcceptOffer("ana", "tentativa-contato", At(13, 10, 1));
        _db.SaveChanges();
        _db.ChangeTracker.Clear();

        Assert.Equal(1, await RunAsync());
        Assert.Equal("ana", _db.Leads.AsNoTracking().Single(l => l.Id == "lead-2").OfferedToBrokerId);
    }

    [Fact]
    public async Task Ofertas_vencidas_acumulam_em_lead_recebido_ate_3()
    {
        AddPoolLeads(5);

        for (var round = 1; round <= 3; round++)
        {
            Assert.Equal(1, await RunAsync());
            await ExpireOffersAsync();
        }

        // 3 leads em "Lead Recebido" (ofertas vencidas, oferecidas por último a ela): não recebe mais.
        Assert.Equal(0, await RunAsync());
        Assert.Equal(0, OpenOffers());
        // Cada rodada ofereceu um lead novo: o que venceu ficou esperando no Recebido, sem voltar para ela.
        var offered = _db.LeadEvents.AsNoTracking().Where(e => e.Kind == LeadEvent.Offered).Select(e => e.LeadId).ToList();
        Assert.Equal(["lead-1", "lead-2", "lead-3"], offered.Order());
    }

    [Fact]
    public async Task Lead_de_dias_anteriores_tambem_entra_na_roleta_os_mais_antigos_primeiro()
    {
        _db.Leads.Add(PoolLead("de-hoje", At(13, 0, 30)));
        _db.Leads.Add(PoolLead("de-ontem", At(12, 15)));
        _db.SaveChanges();

        Assert.Equal(1, await RunAsync());
        Assert.Equal("ana", _db.Leads.AsNoTracking().Single(l => l.Id == "de-ontem").OfferedToBrokerId);
    }

    [Fact]
    public async Task Lead_vencido_nao_volta_para_o_mesmo_corretor()
    {
        AddPoolLeads(1);
        Assert.Equal(1, await RunAsync());
        await ExpireOffersAsync();

        // Só ela na roleta: o lead fica no Recebido dela (pode iniciar quando quiser), sem nova oferta.
        Assert.Equal(0, await RunAsync());
        Assert.Equal(0, OpenOffers());
    }

    [Fact]
    public async Task Corretor_com_3_leads_recebidos_nao_recebe()
    {
        AddReceived(3);
        AddPoolLeads(1);

        Assert.Equal(0, await RunAsync());
    }

    [Fact]
    public async Task Gerente_na_roleta_recebe_mesmo_com_3_leads_recebidos_uma_oferta_por_vez()
    {
        AddManagerAccount();
        AddReceived(3);
        AddPoolLeads(2);

        Assert.Equal(1, await RunAsync());
        Assert.Equal(0, await RunAsync());
        Assert.Equal(1, OpenOffers());
    }

    [Fact]
    public async Task Roleta_geral_so_oferece_a_gerentes()
    {
        // Roleta Geral com um corretor salvo (de antes da regra): o lead sem equipe espera na fila.
        _db.RouletteDays.Add(new RouletteDay("geral", Today, ["ana"], 0, 0, At(13, 8)));
        _db.Leads.Add(PoolLead("sem-equipe", At(13, 0, 1), team: null));
        _db.SaveChanges();

        Assert.Equal(0, await RunAsync());

        // Ana passa a ser gerente: a Roleta Geral oferece a ela.
        AddManagerAccount();
        Assert.Equal(1, await RunAsync());
        Assert.Equal("ana", _db.Leads.AsNoTracking().Single(l => l.Id == "sem-equipe").OfferedToBrokerId);
    }

    [Fact]
    public async Task Roleta_geral_so_distribui_os_leads_do_regional()
    {
        // A outra equipe não ligou a roleta: os leads dela esperam na fila, a Roleta Geral não os oferece a ninguém.
        AddManagerAccount();
        _db.RouletteDays.Add(new RouletteDay("geral", Today, ["ana"], 0, 0, At(13, 8)));
        _db.Leads.Add(PoolLead("de-outra-equipe", At(13, 0, 1), team: "equipe-sem-roleta"));
        _db.SaveChanges();

        Assert.Equal(0, await RunAsync());
        Assert.Equal(new RouletteJobResult(0, 0), await RunJobAsync("geral"));

        _db.Leads.Add(PoolLead("do-regional", At(13, 0, 2), team: null));
        _db.SaveChanges();
        Assert.Equal(new RouletteJobResult(1, 0), await RunJobAsync("geral"));
        Assert.Equal("ana", _db.Leads.AsNoTracking().Single(l => l.Id == "do-regional").OfferedToBrokerId);
        Assert.Null(_db.Leads.AsNoTracking().Single(l => l.Id == "de-outra-equipe").OfferedToBrokerId);
    }

    /// <summary>Botão "Distribuir leads pendentes agora".</summary>
    private async Task<RouletteJobResult> RunJobAsync(string dayId)
    {
        var result = await new RunRouletteJobCommandHandler(new UnitOfWork(_db, _clock), _clock)
            .Handle(new RunRouletteJobCommand(dayId, "distribuir"), CancellationToken.None);
        _db.ChangeTracker.Clear();
        return result;
    }
}
