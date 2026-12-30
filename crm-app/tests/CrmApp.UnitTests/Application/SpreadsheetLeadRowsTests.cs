using CrmApp.Application.Abstractions.Services;
using CrmApp.Application.Features.LeadImports;

namespace CrmApp.UnitTests.Application;

/// <summary>
/// Leitura das abas, a mesma para o arquivo enviado e para a sincronização do Google: por cabeçalho, pelo conteúdo das
/// células ou pelos dois. Os formatos são os das planilhas reais dos gerentes, com dados fictícios.
/// </summary>
public class SpreadsheetLeadRowsTests
{
    private static readonly string[] MetaPrefix =
        ["2026-08-21T09:22:50-05:00", "ag:1202330", "criativo imagem", "as:1202331", "publico aberto 17km", "c:1202332",
         "Palmares", "f:1305975", "Formulario Palmares", "false", "ig"];

    private static SpreadsheetTabReading Read(string tab, params string[][] rows) =>
        SpreadsheetLeadRows.Read([new SpreadsheetTab(tab, rows)]).Single();

    private static string[] MetaRow(int n, params string[] answers) => [$"l:21187{n}", .. MetaPrefix, .. answers];

    [Theory]
    [InlineData("full_name", "phone_number")]
    [InlineData("Nome Completo", "Número do WhatsApp")]
    [InlineData("CLIENTE", "Celular")]
    [InlineData("nome", "e-mail")]
    public void Cabecalho_aceita_os_apelidos_sem_diferenca_de_espaco_acento_e_maiuscula(string name, string contact)
    {
        var reading = Read("Leads", ["obs", name, contact], ["", "Ana Exemplo", contact == "e-mail" ? "ana@example.com" : "(31) 90000-0001"]);

        Assert.Equal(TabHeader.Complete, reading.Header);
        var row = Assert.Single(reading.Rows);
        Assert.Equal("Ana Exemplo", row.Name);
        Assert.True(row.IsValid);
        Assert.Equal(2, row.RowNumber);
    }

    [Fact]
    public void Numero_do_whatsapp_vale_mais_que_o_telefone_do_perfil()
    {
        var reading = Read("Leads", ["full_name", "phone_number", "número_do_whatsapp"], ["Ana", "31900000001", "31900000002"]);

        Assert.Equal("31900000002", reading.Rows.Single().PhoneDigits);
    }

    [Fact]
    public void Work_phone_number_do_meta_e_coluna_de_telefone_mesmo_com_caracteres_invisiveis()
    {
        var reading = Read("MCMV",
            ["id", "created_time", "campaign_name", "qual_seu_valor_de_renda_?", "full_name", "work_phone_number", "lead_status"],
            ["l:1", "2026-12-11T10:00:00-05:00", "Betim", "r$5.000_a_r$_10.000", "Ana Exemplo", "\u202a+55 31 90000\u20110001\u202c", "CREATED"]);

        Assert.Equal(TabHeader.Complete, reading.Header);
        var row = Assert.Single(reading.Rows);
        Assert.Equal("Ana Exemplo", row.Name);
        Assert.Equal("31900000001", row.PhoneDigits);
        Assert.Equal("Betim", row.CampaignName);
        Assert.Equal("r$5.000_a_r$_10.000", row.Income);
    }

    [Fact]
    public void Exportacao_do_meta_sem_cabecalho_traz_id_data_e_campanha()
    {
        var reading = Read("PALMARES",
            MetaRow(1, "morar", "r$_8.000", "Ana Exemplo", "p:+5531900000001", "CREATED"),
            MetaRow(2, "investir", "r$_9.000", "Bia Exemplo", "bia@example.com", "p:+5531900000002", "CREATED"),
            MetaRow(3, "morar", "r$_9.000", "p:+5531900000003", "Caio Exemplo", "CREATED"));

        Assert.Equal(TabHeader.None, reading.Header);
        Assert.True(reading.IsLeadTab);
        Assert.Equal(["Ana Exemplo", "Bia Exemplo", "Caio Exemplo"], reading.Rows.Select(r => r.Name));
        var row = reading.Rows[0];
        Assert.Equal("l:211871", row.ExternalId);
        Assert.Equal(DateTimeOffset.Parse("2026-08-21T09:22:50-05:00"), row.CreatedTime);
        Assert.Equal("Palmares", row.CampaignName);
        Assert.Equal("1202332", row.CampaignId);
        Assert.Equal("31900000001", row.PhoneDigits);
        Assert.Equal("morar", row.Objective);
    }

    [Fact]
    public void Sem_cabecalho_a_cidade_antes_do_telefone_nao_vira_nome()
    {
        var reading = Read("BASE REGIÃO COMPRADA",
            ["ANA EXEMPLO", "NOVA LIMA", "3190000001", "ANA@EXAMPLE.COM"],
            ["BIA EXEMPLO", "NOVA LIMA", "3190000002", "BIA@EXAMPLE.COM"],
            ["CAIO EXEMPLO", "NOVA LIMA", "3190000003", ""],
            ["DAVI EXEMPLO", "CONTAGEM", "3190000004", ""]);

        Assert.Equal(["ANA EXEMPLO", "BIA EXEMPLO", "CAIO EXEMPLO", "DAVI EXEMPLO"], reading.Rows.Select(r => r.Name));
        Assert.Equal("NOVA LIMA", reading.Rows[0].CampaignName);
        Assert.Equal("ana@example.com", reading.Rows[0].Email);
    }

    [Fact]
    public void Sem_cabecalho_a_campanha_antes_do_nome_continua_campanha()
    {
        var reading = Read("Dezembro",
            ["CASTELO", "Ana Exemplo", "5531900000001"], ["CASTELO", "Bia Exemplo", "5531900000002"],
            ["CASTELO", "Caio Exemplo", "5531900000003"]);

        Assert.Equal(["Ana Exemplo", "Bia Exemplo", "Caio Exemplo"], reading.Rows.Select(r => r.Name));
        Assert.All(reading.Rows, r => Assert.Equal("CASTELO", r.CampaignName));
    }

    [Fact]
    public void Data_so_com_digitos_nao_e_confundida_com_telefone()
    {
        var row = Read("Base", ["2026-08-21", "Ana Exemplo", "31900000001"]).Rows.Single();

        Assert.Equal("Ana Exemplo", row.Name);
        Assert.Equal("31900000001", row.PhoneDigits);
    }

    [Fact]
    public void Cabecalho_do_meta_sem_coluna_conhecida_de_nome_usa_o_conteudo_e_nao_importa_o_cabecalho()
    {
        var reading = Read("MCMV",
            ["id", "created_time", "campaign_name", "como_voce_se_chama", "seu_numero"],
            ["l:1", "2026-12-11T10:00:00-0300", "Castelo", "Ana Exemplo", "p:+5531900000001"],
            ["l:2", "2026-12-11T11:00:00-0300", "Castelo", "Bia Exemplo", "p:+5531900000002"]);

        Assert.Equal(TabHeader.Partial, reading.Header);
        Assert.True(reading.IsLeadTab);
        Assert.Equal(["Ana Exemplo", "Bia Exemplo"], reading.Rows.Select(r => r.Name));
        Assert.Equal("l:1", reading.Rows[0].ExternalId);
        Assert.Equal("Castelo", reading.Rows[0].CampaignName);
        Assert.Contains("full_name", reading.MissingColumns);
    }

    [Fact]
    public void Resumo_com_um_telefone_solto_nao_e_aba_de_leads()
    {
        Assert.False(Read("Resumo", ["Mês", "Total"], ["Dezembro", "3"], ["Dúvidas: suporte", "31900000001"]).IsLeadTab);
        Assert.False(Read("Vazia").IsLeadTab);
        Assert.True(Read("Nova", ["full_name", "phone_number"]).IsLeadTab); // só o cabeçalho: espera os leads
    }

    [Fact]
    public void Vaga_de_emprego_e_ignorada_e_vaga_de_garagem_nao()
    {
        Assert.Equal("vagas de emprego", Read("Leads", ["full_name", "phone_number", "qual_sua_idade"], ["Ana", "31900000001", "30"]).SkippedReason);
        Assert.Null(Read("Leads", ["full_name", "phone_number", "tipologia"], ["Ana", "31900000001", "3 quartos, 2 vagas"]).SkippedReason);
        Assert.Null(Read("Leads", ["full_name", "phone_number", "vagas de garagem"], ["Ana", "31900000001", "2 vagas"]).SkippedReason);
    }
}
