using CrmApp.Application.Abstractions.Services;
using CrmApp.Application.Common;
using CrmApp.Application.Features.MetaAds;
using CrmApp.Domain.Entities;
using CrmApp.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;
using static CrmApp.UnitTests.TestData;

namespace CrmApp.UnitTests.Application;

/// <summary>
/// Sincronização da planilha do Meta Ads: o nome da aba não importa. Entra toda aba de leads, com ou sem cabeçalho (a
/// leitura é a do arquivo enviado, ver <see cref="SpreadsheetLeadRowsTests"/>); as outras (resumo, painel) são puladas sem erro; as marcadas como inativas na configuração não são lidas.
/// Roda o handler de verdade, com um Google falso e um banco em memória.
/// </summary>
public class MetaAdsSyncTests : IDisposable
{
    private const string Team = "9";
    private static readonly string[] LeadHeader = ["id", "created_time", "full_name", "phone_number", "email"];

    private readonly CrmDbContext _db;
    private readonly FakeTimeProvider _clock = new(At(11, 18));
    private readonly FakeSheets _sheets = new();

    public MetaAdsSyncTests()
    {
        _clock.SetLocalTimeZone(TimeZoneInfo.CreateCustomTimeZone("Brasilia", Brasilia, "Brasilia", "Brasilia"));
        _db = new CrmDbContext(new DbContextOptionsBuilder<CrmDbContext>()
            .UseInMemoryDatabase($"meta-sync-{Guid.NewGuid()}").Options);
        _db.Stages.Add(new Stage("encaminhar", 1, "Encaminhar", 0, "neutral", false));
        _db.Origins.Add(new Origin("meta-ads", "Meta ADS", 0));
        _db.MetaAdsSettings.Add(new MetaAdsSettings("app", "v19.0", 1, [], false, "", "", "", false));
        _db.SaveChanges();
    }

    public void Dispose()
    {
        _db.Dispose();
        GC.SuppressFinalize(this);
    }

    private void ConfigureSheet(params SheetTab[] extraTabs)
    {
        // Aba principal configurada com um nome que NÃO existe na planilha: não pode atrapalhar.
        _db.TeamSheets.Add(new TeamSheet(Team, "planilha-1", "SBPE", extraTabs));
        _db.LeadSheets.Add(new LeadSheet("planilha-1", Team, LeadSheet.ByLink, At(1)));
        _db.SaveChanges();
    }

    private async Task<TeamSheet> RunAsync()
    {
        var handler = new SyncMetaAdsSheetCommandHandler(new UnitOfWork(_db, _clock), new ReadDbContext(_db), _sheets, _clock);
        await handler.Handle(new SyncMetaAdsSheetCommand(), CancellationToken.None);
        _db.ChangeTracker.Clear();
        return _db.TeamSheets.AsNoTracking().Single(s => s.Id == Team);
    }

    private static string[] Row(int n) =>
        [$"l:{n}", "2026-12-11T18:00:00-0300", $"Lead {n}", $"p:+55319000000{n:D2}", $"lead{n}@example.com"];

    [Fact]
    public async Task Importa_a_aba_de_leads_seja_qual_for_o_nome()
    {
        ConfigureSheet();
        _sheets.Tabs["Leads Novembro"] = [LeadHeader, Row(1), Row(2)];

        var sheet = await RunAsync();

        Assert.Equal(2, _db.Leads.Count());
        Assert.Equal(2, sheet.LastSync!.Imported);
        Assert.Equal(0, sheet.LastSync.Errors);
        Assert.Null(sheet.LastSync.Message);
        Assert.All(_db.Leads, l => Assert.Equal(Team, l.ManagerId));
        var leadSheet = _db.LeadSheets.AsNoTracking().Single();
        Assert.Equal("Leads Meta", leadSheet.Title); // nome mostrado no Armazenamento
        Assert.Equal(2, leadSheet.LastSync!.Imported);
        Assert.All(_db.Leads, l => Assert.Equal("planilha-1", l.SourceSheetId)); // o "Excluir leads" apaga estes
    }

    [Fact]
    public async Task Equipe_com_varias_planilhas_le_todas_e_cada_lead_guarda_a_sua()
    {
        ConfigureSheet();
        _db.LeadSheets.Add(new LeadSheet("planilha-2", Team, LeadSheet.ByShare, At(2)));
        _db.SaveChanges();
        _sheets.BySheet["planilha-1"] = new() { ["Leads"] = [LeadHeader, Row(1)] };
        _sheets.BySheet["planilha-2"] = new() { ["Outra aba"] = [LeadHeader, Row(2), Row(3)] };

        var team = await RunAsync();

        Assert.Equal(3, team.LastSync!.Imported); // a equipe leva a soma
        Assert.Equal("planilha-1", _db.Leads.Single(l => l.Name == "Lead 1").SourceSheetId);
        Assert.Equal(2, _db.Leads.Count(l => l.SourceSheetId == "planilha-2"));
        Assert.Equal(2, _db.LeadSheets.AsNoTracking().Single(s => s.Id == "planilha-2").LastSync!.Imported);
    }

    [Fact]
    public async Task Planilha_do_regional_importa_os_leads_sem_equipe_ao_lado_das_equipes()
    {
        ConfigureSheet();
        _db.LeadSheets.Add(new LeadSheet("planilha-regional", null, LeadSheet.ByShare, At(2)));
        _db.SaveChanges();
        _sheets.BySheet["planilha-1"] = new() { ["Leads"] = [LeadHeader, Row(1)] };
        _sheets.BySheet["planilha-regional"] = new() { ["Leads"] = [LeadHeader, Row(2), Row(1)] }; // Lead 1 já é da equipe

        var team = await RunAsync();

        Assert.Equal(1, team.LastSync!.Imported); // a equipe só leva a planilha dela
        var regionalLead = _db.Leads.Single(l => l.SourceSheetId == "planilha-regional");
        Assert.Equal("Lead 2", regionalLead.Name);
        Assert.Null(regionalLead.ManagerId); // fica com o regional
        var regional = _db.LeadSheets.AsNoTracking().Single(s => s.Id == "planilha-regional").LastSync!;
        Assert.Equal(1, regional.Imported);
        Assert.Equal(1, regional.Duplicated); // duplicado em qualquer equipe
    }

    [Fact]
    public async Task Importa_todas_as_abas_de_leads_e_pula_as_outras_sem_erro()
    {
        ConfigureSheet();
        _sheets.Tabs["MCMV"] = [LeadHeader, Row(1)];
        _sheets.Tabs["Página2"] = [LeadHeader, Row(2), Row(3)];
        _sheets.Tabs["Resumo"] = [["Mês", "Total"], ["Dezembro", "3"]];

        var sheet = await RunAsync();

        Assert.Equal(3, _db.Leads.Count());
        Assert.Equal(0, sheet.LastSync!.Errors);
        Assert.Null(sheet.LastSync.Message);
    }

    [Fact]
    public async Task Importa_abas_sem_cabecalho_e_com_outros_nomes_de_coluna_e_registra_como_leu()
    {
        ConfigureSheet();
        _db.LeadImports.Add(LeadImport.Request("meta-ads", null, null, null, "Laura", At(11, 17), Team));
        _db.SaveChanges();
        _sheets.Tabs["MCMV"] = [["ID", "Created Time", "Nome Completo", "Número do WhatsApp"],
            ["l:1", "2026-12-11T10:00:00-0300", "Ana Exemplo", "p:+5531900000001"]];
        _sheets.Tabs["Dezembro"] = [["Bia Exemplo", "5531900000002", "r$_10.000_a_r$_15.000", "CAMPANHA CASTELO"]];
        _sheets.Tabs["Contratação"] = [["full_name", "phone_number"], ["Candidato", "31900000003"]];

        await RunAsync();
        var sheet = await RunAsync(); // o ciclo seguinte não duplica

        Assert.Equal(["Ana Exemplo", "Bia Exemplo"], _db.Leads.Select(l => l.Name).ToList().Order());
        Assert.Equal(2, sheet.LastSync!.Duplicated);
        var log = _db.LeadImports.AsNoTracking().Single().Log.Select(e => $"{e.Level}: {e.Text}").ToList();
        Assert.Contains(log, l => l.StartsWith("aviso: Aba \"Dezembro\": sem cabeçalho"));
        Assert.Contains("aviso: Aba \"Contratação\" pulada: vagas de emprego.", log);
    }

    [Fact]
    public async Task Excluido_de_aba_sem_cabecalho_nao_volta()
    {
        ConfigureSheet();
        _sheets.Tabs["Base"] = [["Bia Exemplo", "31900000002"]];
        await RunAsync();
        var delete = new DeleteSheetLeadsCommandHandler(new UnitOfWork(_db, _clock), new RegionalAccess(), _clock);
        Assert.Equal(1, await delete.Handle(new DeleteSheetLeadsCommand("planilha-1"), CancellationToken.None));
        _db.ChangeTracker.Clear();

        await RunAsync();

        Assert.Empty(_db.Leads);
    }

    [Fact]
    public async Task Testar_conexao_mostra_as_mesmas_abas_que_a_sincronizacao_importa()
    {
        ConfigureSheet();
        _sheets.Tabs["Leads"] = [LeadHeader, Row(1)];
        _sheets.Tabs["Base"] = [["Bia Exemplo", "31900000002"]];
        _sheets.Tabs["Resumo"] = [["Mês", "Total"], ["Dezembro", "3"]];
        var handler = new TestMetaAdsConnectionCommandHandler(new ReadDbContext(_db), _sheets, new RegionalAccess());

        var result = await handler.Handle(new TestMetaAdsConnectionCommand(Team), CancellationToken.None);

        Assert.True(result.Success);
        Assert.Equal(["Leads", "Base"], result.Tabs.Where(t => t.Imported).Select(t => t.Name));
        Assert.Empty(result.Tabs.Single(t => t.Name == "Base").Headers);
    }

    [Fact]
    public async Task Aba_marcada_como_inativa_nao_e_lida()
    {
        ConfigureSheet(new SheetTab("teste", false));
        _sheets.Tabs["Leads"] = [LeadHeader, Row(1)];
        _sheets.Tabs["Teste"] = [LeadHeader, Row(2)];

        await RunAsync();

        Assert.Equal("Lead 1", Assert.Single(_db.Leads).Name);
        Assert.DoesNotContain("Teste", _sheets.ReadTabs);
    }

    [Fact]
    public async Task Sem_nenhuma_aba_de_leads_avisa_sem_contar_as_linhas_como_erro()
    {
        ConfigureSheet();
        _sheets.Tabs["Resumo"] = [["Mês", "Total"], ["Dezembro", "3"], ["Novembro", "5"]];

        var sheet = await RunAsync();

        Assert.Empty(_db.Leads);
        Assert.Equal(1, sheet.LastSync!.Errors);
        Assert.Contains("nenhuma aba tem as colunas de nome e telefone/e-mail", sheet.LastSync.Message);
        Assert.Contains("Resumo", sheet.LastSync.Message);
    }

    [Fact]
    public async Task Pedido_manual_termina_com_o_registro_do_que_aconteceu()
    {
        ConfigureSheet();
        _db.LeadImports.Add(LeadImport.Request("meta-ads", null, null, null, "Laura", At(11, 17), Team));
        _db.SaveChanges();
        _sheets.Tabs["Resumo"] = [["Mês", "Total"], ["Dezembro", "3"]];
        _sheets.Tabs["Leads"] = [LeadHeader, Row(1), ["l:2", "", "", "p:+5531900000002", ""], Row(1)];

        await RunAsync();

        var request = _db.LeadImports.AsNoTracking().Single();
        Assert.Equal("concluido", request.Status);
        Assert.Equal(new LeadImportSummary(1, 1, 1), request.Summary);
        var log = request.Log.Select(e => $"{e.Level}: {e.Text}").ToList();
        Assert.Contains(log, l => l.StartsWith("info: Planilha \"Leads Meta\" aberta: 2 aba(s)"));
        Assert.Contains(log, l => l.StartsWith("info: Aba \"Resumo\" pulada") && l.Contains("Mês, Total"));
        Assert.Contains(log, l => l.StartsWith("aviso: Aba \"Leads\": colunas não encontradas") && l.Contains("campaign_name"));
        Assert.Contains("aviso: Aba \"Leads\", linha 3: sem nome.", log);
        Assert.Contains("aviso: Aba \"Leads\": 1 novo(s), 1 já existente(s), 1 com erro.", log);
    }

    [Fact]
    public async Task Pedido_manual_sem_acesso_ao_google_falha_com_a_mensagem_no_registro()
    {
        ConfigureSheet();
        _db.LeadImports.Add(LeadImport.Request("meta-ads", null, null, null, "Laura", At(11, 17), Team));
        _db.SaveChanges();
        _sheets.Error = new GoogleSheetsException("sem acesso", 403);

        await RunAsync();

        var request = _db.LeadImports.AsNoTracking().Single();
        Assert.Equal("erro", request.Status);
        var entry = Assert.Single(request.Log);
        Assert.Equal("erro", entry.Level);
        Assert.Contains("compartilhe a planilha com robo@projeto.iam.gserviceaccount.com", entry.Text);
    }

    [Fact]
    public async Task Leads_excluidos_no_armazenamento_nao_voltam_e_os_novos_da_planilha_entram()
    {
        ConfigureSheet();
        string[] semId = ["", "", "Sem Id", "p:+5531900000050", ""];
        _sheets.Tabs["Leads"] = [LeadHeader, Row(1), Row(2), semId];
        await RunAsync();
        Assert.Equal(3, _db.Leads.Count());

        _clock.Advance(TimeSpan.FromHours(1));
        var delete = new DeleteSheetLeadsCommandHandler(new UnitOfWork(_db, _clock), new RegionalAccess(), _clock);
        Assert.Equal(3, await delete.Handle(new DeleteSheetLeadsCommand("planilha-1"), CancellationToken.None));
        _db.ChangeTracker.Clear();

        // As linhas apagadas continuam na planilha: não voltam. Mesmo contato com outro id, de antes da exclusão, idem.
        string[] repetida = ["l:90", "2026-12-11T18:10:00-0300", "Lead 1", "p:+5531900000001", ""];
        _sheets.Tabs["Leads"] = [LeadHeader, Row(1), Row(2), semId, repetida];
        var sheet = await RunAsync();
        Assert.Empty(_db.Leads);
        Assert.Equal(0, sheet.LastSync!.Imported);
        Assert.Equal(0, sheet.LastSync.Errors);

        // Linha nova entra; quem se cadastra de novo depois da exclusão também.
        _clock.Advance(TimeSpan.FromHours(2));
        string[] recadastro = ["l:91", "2026-12-11T20:00:00-0300", "Lead 1 de novo", "p:+5531900000001", ""];
        _sheets.Tabs["Leads"] = [LeadHeader, Row(1), Row(2), semId, repetida, Row(3), recadastro];
        await RunAsync();
        await RunAsync();
        Assert.Equal(["Lead 1 de novo", "Lead 3"], _db.Leads.Select(l => l.Name).ToList().Order());
    }

    private sealed class RegionalAccess : ICurrentAccess
    {
        public Task<AccessContext> GetAsync(CancellationToken cancellationToken) =>
            Task.FromResult(new AccessContext("22", "gerente-regional", null, null));
    }

    /// <summary>Google falso: as abas (na ordem em que foram criadas) e as linhas de cada uma.</summary>
    internal sealed class FakeSheets : IGoogleSheetsReader
    {
        public Dictionary<string, string[][]> Tabs { get; } = [];
        public List<string> ReadTabs { get; } = [];
        /// <summary>Abas por planilha (quando o teste usa mais de uma); sem a planilha aqui, vale <see cref="Tabs"/>.</summary>
        public Dictionary<string, Dictionary<string, string[][]>> BySheet { get; } = [];

        private Dictionary<string, string[][]> TabsOf(string sheetId) => BySheet.GetValueOrDefault(sheetId) ?? Tabs;
        public GoogleSheetsException? Error { get; set; }
        /// <summary>Planilhas compartilhadas com a service account (Drive).</summary>
        public List<SharedSpreadsheet> Shared { get; } = [];
        public GoogleSheetsException? DriveError { get; set; }

        public string? CredentialEmail => "robo@projeto.iam.gserviceaccount.com";

        public Task<SpreadsheetInfo> GetSpreadsheetAsync(string sheetId, CancellationToken cancellationToken) =>
            Error is not null
                ? Task.FromException<SpreadsheetInfo>(Error)
                : Task.FromResult(new SpreadsheetInfo("Leads Meta", TabsOf(sheetId).Keys.ToList()));

        public Task<IReadOnlyDictionary<string, IReadOnlyList<IReadOnlyList<string>>>> GetRowsAsync(
            string sheetId, IReadOnlyList<string> tabs, CancellationToken cancellationToken)
        {
            ReadTabs.AddRange(tabs);
            return Task.FromResult<IReadOnlyDictionary<string, IReadOnlyList<IReadOnlyList<string>>>>(
                tabs.ToDictionary(t => t, t => (IReadOnlyList<IReadOnlyList<string>>)TabsOf(sheetId)[t]));
        }

        public Task<IReadOnlyList<SharedSpreadsheet>> ListSharedSpreadsheetsAsync(CancellationToken cancellationToken) =>
            DriveError is not null
                ? Task.FromException<IReadOnlyList<SharedSpreadsheet>>(DriveError)
                : Task.FromResult<IReadOnlyList<SharedSpreadsheet>>(Shared.ToList());
    }
}
