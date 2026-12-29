using CrmApp.Application.Abstractions.Services;
using CrmApp.Application.Common;
using CrmApp.Application.Features.MetaAds;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using CrmApp.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;
using static CrmApp.UnitTests.TestData;

namespace CrmApp.UnitTests.Application;

/// <summary>
/// Planilha que chega só por compartilhamento com a service account: liga sozinha à equipe do gerente que compartilhou
/// (mesmo e-mail do login) quando a equipe não tem planilha; nos outros casos espera a escolha da equipe na tela.
/// </summary>
public class ReceivedSheetsTests : IDisposable
{
    private const string Laura = "9";
    private const string Mikaelly = "15";

    private readonly CrmDbContext _db;
    private readonly FakeTimeProvider _clock = new(At(11, 18));
    private readonly MetaAdsSyncTests.FakeSheets _google = new();
    private readonly FakeSignal _signal = new();

    public ReceivedSheetsTests()
    {
        _db = new CrmDbContext(new DbContextOptionsBuilder<CrmDbContext>()
            .UseInMemoryDatabase($"received-{Guid.NewGuid()}").Options);
        _db.MetaAdsSettings.Add(new MetaAdsSettings("app", "v19.0", 1, [], false, "", "", "", false));
        _db.Accounts.Add(new Account(Laura, "Laura Sousa", "laura@mvpteam.com.br", "gerente", "ativo", null, null, At(1), null, null, null));
        _db.Accounts.Add(new Account(Mikaelly, "Mikaelly Castro", "mikaelly@mvpteam.com.br", "gerente", "ativo", null, null, At(1), null, null, null));
        _db.Accounts.Add(new Account("1", "João Paiva", "joao.paiva@direcional.com.br", "gerente-regional", "ativo", null, null, At(1), null, null, null));
        _db.SaveChanges();
    }

    public void Dispose()
    {
        _db.Dispose();
        GC.SuppressFinalize(this);
    }

    private async Task<DiscoverSharedSheetsOutcome> DiscoverAsync()
    {
        var handler = new DiscoverSharedSheetsCommandHandler(new UnitOfWork(_db, _clock), new ReadDbContext(_db), _google, _clock);
        var outcome = await handler.Handle(new DiscoverSharedSheetsCommand(), CancellationToken.None);
        _db.ChangeTracker.Clear();
        return outcome;
    }

    private void Share(string id, string title, string? email) =>
        _google.Shared.Add(new SharedSpreadsheet(id, title, email, null));

    private ReceivedSheet Received(string id) => _db.ReceivedSheets.AsNoTracking().Single(s => s.Id == id);

    private List<string> SheetsOf(string team) =>
        _db.LeadSheets.AsNoTracking().Where(s => s.ManagerId == team).OrderBy(s => s.Id).Select(s => s.Id).ToList();

    private static AccessContext Manager(string team) => new(team, Catalogs.ManagerRole, team, null);
    private static readonly AccessContext Regional = new("1", "gerente-regional", null, null);

    [Fact]
    public async Task Gerente_compartilha_e_a_planilha_entra_sozinha_na_equipe()
    {
        Share("arquivo-1", "Leads Laura", "Laura@MvpTeam.com.br"); // caixa diferente do login: vale igual

        var outcome = await DiscoverAsync();

        Assert.Equal(1, outcome.Linked);
        Assert.Equal(["arquivo-1"], SheetsOf(Laura));
        Assert.Equal(LeadSheet.ByShare, _db.LeadSheets.AsNoTracking().Single().AddedBy);
        Assert.NotNull(_db.TeamSheets.AsNoTracking().SingleOrDefault(t => t.Id == Laura)); // configuração da equipe
        var received = Received("arquivo-1");
        Assert.Equal(ReceivedSheet.Linked, received.Status);
        Assert.True(received.Automatic);
        Assert.Equal(Laura, received.ManagerId);
    }

    [Fact]
    public async Task Equipe_que_ja_tem_planilha_ganha_mais_uma_sem_perder_a_atual()
    {
        _db.TeamSheets.Add(new TeamSheet(Laura, "planilha-atual"));
        _db.LeadSheets.Add(new LeadSheet("planilha-atual", Laura, LeadSheet.ByLink, At(1)));
        _db.SaveChanges();
        Share("arquivo-2", "Leads novos", "laura@mvpteam.com.br");
        Share("arquivo-2b", "Mais leads", "laura@mvpteam.com.br"); // duas no mesmo ciclo

        var outcome = await DiscoverAsync();

        Assert.Equal(2, outcome.Linked);
        Assert.Equal(["arquivo-2", "arquivo-2b", "planilha-atual"], SheetsOf(Laura));
        Assert.Equal("planilha-atual", _db.TeamSheets.AsNoTracking().Single().SheetId); // o link continua o mesmo
    }

    [Fact]
    public async Task Email_que_nao_e_de_gerente_espera_a_equipe_uma_vez_so_e_some_ao_perder_o_acesso()
    {
        Share("arquivo-3", "Planilha pessoal", "laura.pessoal@gmail.com");
        Share("arquivo-4", "Do regional", "joao.paiva@direcional.com.br");

        Assert.Equal(2, (await DiscoverAsync()).Pending);
        Assert.Equal(0, (await DiscoverAsync()).Pending); // já conhecidas: não duplica
        Assert.Equal(2, _db.ReceivedSheets.Count());
        Assert.All(_db.ReceivedSheets, s => Assert.Null(s.ManagerId));
        Assert.Empty(_db.LeadSheets);

        _google.Shared.RemoveAll(s => s.Id == "arquivo-3"); // tiraram o compartilhamento
        await DiscoverAsync();

        Assert.Equal("arquivo-4", Assert.Single(_db.ReceivedSheets).Id);
    }

    [Fact]
    public async Task Drive_api_desligada_grava_o_aviso_sem_mexer_em_nada()
    {
        _google.DriveError = new GoogleSheetsException("O Google respondeu 403.", 403);

        var outcome = await DiscoverAsync();

        Assert.Contains("ative a Google Drive API", outcome.Message);
        var settings = _db.MetaAdsSettings.AsNoTracking().Single();
        Assert.Equal(outcome.Message, settings.DriveCheckMessage);
        Assert.NotNull(settings.DriveCheckedAt);
        Assert.Empty(_db.ReceivedSheets);

        _google.DriveError = null; // ativou a API: o aviso some no ciclo seguinte
        await DiscoverAsync();
        Assert.Null(_db.MetaAdsSettings.AsNoTracking().Single().DriveCheckMessage);
    }

    [Fact]
    public async Task Regional_escolhe_a_equipe_e_a_sincronizacao_e_acordada()
    {
        Share("arquivo-5", "Leads Mikaelly", "mikaelly.pessoal@gmail.com");
        await DiscoverAsync();

        var dto = await LinkAsync(Regional, "arquivo-5", Mikaelly);

        Assert.Equal(ReceivedSheet.Linked, dto.Status);
        Assert.Equal("Mikaelly Castro", dto.TeamName);
        Assert.False(dto.Automatic);
        Assert.Equal(["arquivo-5"], SheetsOf(Mikaelly));
        Assert.Equal("Leads Mikaelly", _db.LeadSheets.AsNoTracking().Single().Title);
        Assert.Equal(1, _signal.Requests);
    }

    [Fact]
    public async Task Gerente_adiciona_na_propria_equipe_sem_trocar_a_planilha_nem_as_abas_ignoradas()
    {
        _db.TeamSheets.Add(new TeamSheet(Laura, "planilha-atual", "SBPE", [new SheetTab("Testes", false)]));
        _db.LeadSheets.Add(new LeadSheet("planilha-atual", Laura, LeadSheet.ByLink, At(1)));
        _db.SaveChanges();
        Share("arquivo-6", "Leads novos", "laura.pessoal@gmail.com");
        await DiscoverAsync();

        await LinkAsync(Manager(Laura), "arquivo-6", null);

        Assert.Equal(["arquivo-6", "planilha-atual"], SheetsOf(Laura));
        var team = _db.TeamSheets.AsNoTracking().Single();
        Assert.Equal("planilha-atual", team.SheetId);
        Assert.Equal("Testes", Assert.Single(team.ExtraTabs).Name);
    }

    [Fact]
    public async Task Gerente_nao_adiciona_na_equipe_de_outro()
    {
        Share("arquivo-7", "Sem dono", "alguem@gmail.com");
        await DiscoverAsync();

        await Assert.ThrowsAsync<ForbiddenException>(() => LinkAsync(Manager(Mikaelly), "arquivo-7", Laura));
        Assert.Empty(_db.LeadSheets);
    }

    [Fact]
    public async Task Descartada_nao_volta_e_corretor_nao_acessa()
    {
        Share("arquivo-9", "Controle financeiro", "alguem@gmail.com");
        await DiscoverAsync();

        var handler = new DiscardReceivedSheetCommandHandler(new UnitOfWork(_db, _clock), new FixedAccess(Manager(Laura)), _clock);
        await handler.Handle(new DiscardReceivedSheetCommand("arquivo-9"), CancellationToken.None);
        _db.ChangeTracker.Clear();
        await DiscoverAsync();

        Assert.Equal(ReceivedSheet.Discarded, Received("arquivo-9").Status);
        Assert.Empty((await ListAsync(Regional)).Pending);
        await Assert.ThrowsAsync<ForbiddenException>(() => ListAsync(new AccessContext("50", Catalogs.BrokerRole, Laura, "50")));
    }

    [Fact]
    public async Task Pendente_cujo_link_foi_colado_na_equipe_deixa_de_esperar()
    {
        Share("arquivo-10", "Leads", "alguem@gmail.com");
        await DiscoverAsync();
        _db.LeadSheets.Add(new LeadSheet("arquivo-10", Mikaelly, LeadSheet.ByLink, At(11)));
        _db.SaveChanges();

        await DiscoverAsync();

        var received = Received("arquivo-10");
        Assert.Equal(ReceivedSheet.Linked, received.Status);
        Assert.Equal(Mikaelly, received.ManagerId);
    }

    [Fact]
    public async Task Regional_adiciona_para_todas_as_equipes_e_a_planilha_fica_sem_equipe()
    {
        Share("arquivo-11", "Leads Regional", "joao.paiva@direcional.com.br");
        await DiscoverAsync();

        var dto = await LinkAsync(Regional, "arquivo-11", null, allTeams: true);

        Assert.Equal(ReceivedSheet.Linked, dto.Status);
        Assert.Null(dto.ManagerId);
        var sheet = _db.LeadSheets.AsNoTracking().Single();
        Assert.Equal("arquivo-11", sheet.Id);
        Assert.Null(sheet.ManagerId);
        Assert.Empty(_db.TeamSheets); // não cria configuração de equipe
        Assert.Equal(1, _signal.Requests);

        // O gerente de equipe não vê a planilha do regional entre as recebidas.
        Assert.Empty((await ListAsync(Manager(Laura))).RecentlyLinked);
        Assert.Single((await ListAsync(Regional)).RecentlyLinked);
    }

    [Fact]
    public async Task Gerente_de_equipe_nao_adiciona_para_todas_as_equipes()
    {
        Share("arquivo-12", "Sem dono", "alguem@gmail.com");
        await DiscoverAsync();

        await Assert.ThrowsAsync<ForbiddenException>(() => LinkAsync(Manager(Laura), "arquivo-12", null, allTeams: true));
        Assert.Empty(_db.LeadSheets);
    }

    [Fact]
    public async Task Excluir_leads_da_planilha_do_regional_apaga_so_os_que_ainda_estao_sem_equipe()
    {
        _db.Stages.Add(new Stage("encaminhar", 1, "Encaminhar", 2, "neutral", false));
        _db.LeadSheets.Add(new LeadSheet("planilha-regional", null, LeadSheet.ByShare, At(1)));
        ImportedLead("a", null, "planilha-regional");
        ImportedLead("b", Laura, "planilha-regional"); // já encaminhado para a equipe da Laura: fica
        _db.SaveChanges();

        Assert.Equal(1, await DeleteLeadsAsync(Regional, "planilha-regional"));
        Assert.Equal("b", Assert.Single(_db.Leads.AsNoTracking()).Id);
        Assert.Single(_db.LeadSheets); // continua sendo lida
    }

    // ---------- "Excluir leads" da planilha no Armazenamento ----------

    private void ImportedLead(string id, string? team, string? sheetId, string stage = "encaminhar")
    {
        var lead = NewLead(id, stage);
        lead.AssignTeam(team);
        if (sheetId is not null) lead.MarkImportedFrom(sheetId);
        _db.Leads.Add(lead);
    }

    private async Task<int> DeleteLeadsAsync(AccessContext access, string sheetId)
    {
        var handler = new DeleteSheetLeadsCommandHandler(new UnitOfWork(_db, _clock), new FixedAccess(access), _clock);
        var deleted = await handler.Handle(new DeleteSheetLeadsCommand(sheetId), CancellationToken.None);
        _db.ChangeTracker.Clear();
        return deleted;
    }

    [Fact]
    public async Task Excluir_leads_apaga_so_os_da_planilha_e_ela_continua_na_equipe()
    {
        _db.Stages.Add(new Stage("encaminhar", 1, "Encaminhar", 3, "neutral", false));
        _db.Stages.Add(new Stage("primeiro-contato", 2, "Primeiro Contato", 1, "neutral", false));
        _db.TeamSheets.Add(new TeamSheet(Laura, "planilha-link"));
        _db.LeadSheets.Add(new LeadSheet("planilha-link", Laura, LeadSheet.ByLink, At(1)));
        _db.LeadSheets.Add(new LeadSheet("planilha-share", Laura, LeadSheet.ByShare, At(2)));
        ImportedLead("a", Laura, "planilha-share");
        ImportedLead("b", Laura, "planilha-share", "primeiro-contato");
        ImportedLead("c", Laura, "planilha-link");
        ImportedLead("d", Laura, null); // cadastrado à mão
        _db.SaveChanges();
        Share("planilha-share", "Leads novos", "laura@mvpteam.com.br");
        await DiscoverAsync();

        var deleted = await DeleteLeadsAsync(Manager(Laura), "planilha-share");

        Assert.Equal(2, deleted);
        Assert.Equal(["c", "d"], _db.Leads.AsNoTracking().OrderBy(l => l.Id).Select(l => l.Id).ToList());
        Assert.Equal(["planilha-link", "planilha-share"], SheetsOf(Laura));
        Assert.Equal(2, _db.Stages.AsNoTracking().Single(s => s.Id == "encaminhar").Total);
        Assert.Equal(0, _db.Stages.AsNoTracking().Single(s => s.Id == "primeiro-contato").Total);
        Assert.Equal(ReceivedSheet.Linked, Received("planilha-share").Status);
        Assert.Equal(2, _db.DeletedSheetLeads.Count(d => d.SheetId == "planilha-share"));
    }

    [Fact]
    public async Task Excluir_leads_mantem_o_link_e_gerente_de_outra_equipe_ou_corretor_nao_excluem()
    {
        _db.TeamSheets.Add(new TeamSheet(Laura, "planilha-link"));
        _db.LeadSheets.Add(new LeadSheet("planilha-link", Laura, LeadSheet.ByLink, At(1)));
        _db.SaveChanges();

        await Assert.ThrowsAsync<NotFoundException>(() => DeleteLeadsAsync(Manager(Mikaelly), "planilha-link"));
        await Assert.ThrowsAsync<ForbiddenException>(() => DeleteLeadsAsync(new AccessContext("50", Catalogs.BrokerRole, Laura, "50"), "planilha-link"));

        Assert.Equal(0, await DeleteLeadsAsync(Regional, "planilha-link"));
        Assert.Single(_db.LeadSheets);
        Assert.Equal("planilha-link", _db.TeamSheets.AsNoTracking().Single().SheetId);
    }

    private async Task<ReceivedSheetDto> LinkAsync(AccessContext access, string id, string? managerId, bool allTeams = false)
    {
        var handler = new LinkReceivedSheetCommandHandler(new UnitOfWork(_db, _clock), new FixedAccess(access), _signal, _clock);
        var dto = await handler.Handle(new LinkReceivedSheetCommand(id, managerId, allTeams), CancellationToken.None);
        _db.ChangeTracker.Clear();
        return dto;
    }

    private Task<ReceivedSheetsDto> ListAsync(AccessContext access) =>
        new GetReceivedSheetsQueryHandler(new ReadDbContext(_db), new FixedAccess(access), _google, _clock)
            .Handle(new GetReceivedSheetsQuery(), CancellationToken.None);

    private sealed class FixedAccess(AccessContext access) : ICurrentAccess
    {
        public Task<AccessContext> GetAsync(CancellationToken cancellationToken) => Task.FromResult(access);
    }

    private sealed class FakeSignal : IMetaAdsSyncSignal
    {
        public int Requests { get; private set; }
        public void Request() => Requests++;
        public Task WaitAsync(TimeSpan timeout, CancellationToken cancellationToken) => Task.CompletedTask;
    }
}
