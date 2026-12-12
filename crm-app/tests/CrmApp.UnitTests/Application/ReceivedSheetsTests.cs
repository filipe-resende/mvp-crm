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

    private TeamSheet? TeamSheetOf(string team) => _db.TeamSheets.AsNoTracking().SingleOrDefault(s => s.Id == team);

    private static AccessContext Manager(string team) => new(team, Catalogs.ManagerRole, team, null);
    private static readonly AccessContext Regional = new("1", "gerente-regional", null, null);

    [Fact]
    public async Task Gerente_compartilha_e_a_planilha_liga_sozinha_na_equipe_sem_planilha()
    {
        Share("arquivo-1", "Leads Laura", "Laura@MvpTeam.com.br"); // caixa diferente do login: vale igual

        var outcome = await DiscoverAsync();

        Assert.Equal(1, outcome.Linked);
        Assert.Equal("arquivo-1", TeamSheetOf(Laura)!.SheetId);
        var received = Received("arquivo-1");
        Assert.Equal(ReceivedSheet.Linked, received.Status);
        Assert.True(received.Automatic);
        Assert.Equal(Laura, received.ManagerId);
    }

    [Fact]
    public async Task Equipe_que_ja_tem_planilha_nao_e_trocada_sozinha()
    {
        _db.TeamSheets.Add(new TeamSheet(Laura, "planilha-atual"));
        _db.SaveChanges();
        Share("arquivo-2", "Leads novos", "laura@mvpteam.com.br");

        var outcome = await DiscoverAsync();

        Assert.Equal(0, outcome.Linked);
        Assert.Equal(1, outcome.Pending);
        Assert.Equal("planilha-atual", TeamSheetOf(Laura)!.SheetId);
        var received = Received("arquivo-2");
        Assert.Equal(ReceivedSheet.Pending, received.Status);
        Assert.Equal(Laura, received.ManagerId); // equipe sugerida
        Assert.Contains("já tem outra planilha", received.Note);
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
        Assert.Empty(_db.TeamSheets);

        _google.Shared.RemoveAll(s => s.Id == "arquivo-3"); // o gerente tirou o compartilhamento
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
        Assert.Equal("arquivo-5", TeamSheetOf(Mikaelly)!.SheetId);
        Assert.Equal(1, _signal.Requests);
    }

    [Fact]
    public async Task Gerente_usa_na_propria_equipe_trocando_a_planilha_e_mantendo_as_abas_ignoradas()
    {
        _db.TeamSheets.Add(new TeamSheet(Laura, "planilha-atual", "SBPE", [new SheetTab("Testes", false)]));
        _db.SaveChanges();
        Share("arquivo-6", "Leads novos", "laura@mvpteam.com.br");
        await DiscoverAsync();

        await LinkAsync(Manager(Laura), "arquivo-6", null);

        var sheet = TeamSheetOf(Laura)!;
        Assert.Equal("arquivo-6", sheet.SheetId);
        Assert.Equal("Testes", Assert.Single(sheet.ExtraTabs).Name);
    }

    [Fact]
    public async Task Gerente_nao_ve_nem_usa_a_planilha_sugerida_para_outra_equipe()
    {
        _db.TeamSheets.Add(new TeamSheet(Laura, "planilha-atual"));
        _db.SaveChanges();
        Share("arquivo-7", "Leads Laura 2", "laura@mvpteam.com.br");
        Share("arquivo-8", "Sem dono", "alguem@gmail.com");
        await DiscoverAsync();

        var list = await ListAsync(Manager(Mikaelly));

        Assert.Equal("arquivo-8", Assert.Single(list.Pending).Id);
        await Assert.ThrowsAsync<NotFoundException>(() => LinkAsync(Manager(Mikaelly), "arquivo-7", null));
        Assert.Equal(2, (await ListAsync(Regional)).Pending.Count);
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
        _db.TeamSheets.Add(new TeamSheet(Mikaelly, "arquivo-10"));
        _db.SaveChanges();

        await DiscoverAsync();

        var received = Received("arquivo-10");
        Assert.Equal(ReceivedSheet.Linked, received.Status);
        Assert.Equal(Mikaelly, received.ManagerId);
    }

    private async Task<ReceivedSheetDto> LinkAsync(AccessContext access, string id, string? managerId)
    {
        var handler = new LinkReceivedSheetCommandHandler(new UnitOfWork(_db, _clock), new FixedAccess(access), _signal, _clock);
        var dto = await handler.Handle(new LinkReceivedSheetCommand(id, managerId), CancellationToken.None);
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
