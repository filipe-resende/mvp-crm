using System.Text.RegularExpressions;
using CrmApp.Application.Abstractions.Services;
using CrmApp.Application.Features.MetaAds;

namespace CrmApp.Application.Features.LeadImports;

/// <summary>Leitura de uma aba: as linhas com dados e, se a aba foi ignorada, o motivo.</summary>
internal sealed record SpreadsheetTabReading(string Tab, IReadOnlyList<MetaAdsSheetRow> Rows, string? SkippedReason);

/// <summary>
/// Interpreta as abas de uma planilha enviada em "Importar Leads".
/// <list type="bullet">
/// <item>Com cabeçalho: colunas pelo <b>nome</b> (exportação do Meta Ads e os apelidos em português da tela).</item>
/// <item>Sem cabeçalho (abas coladas à mão): cada célula pelo conteúdo: telefone <c>p:+55...</c>, renda <c>r$...</c>,
/// moradia/investimento; o nome é o texto logo antes do telefone e o empreendimento, o texto restante.</item>
/// <item>Abas de candidatos a vaga de emprego (formulários de contratação) são ignoradas.</item>
/// </list>
/// </summary>
internal static partial class SpreadsheetLeadRows
{
    private static readonly string[] IdColumns = ["id", "lead_id"];
    private static readonly string[] CreatedColumns = ["created_time", "data", "data_de_cadastro", "data_cadastro", "criado_em"];
    private static readonly string[] NameColumns =
    [
        "full_name", "nome_completo", "nome", "nome_lead", "nome_do_lead", "nomes", "cliente", "lead", "contato",
        "comprador", "razao_social", "primeiro_nome", "nome_cadastro",
    ];
    private static readonly string[] PhoneColumns =
    [
        "phone_number", "numero_do_whatsapp", "whatsapp", "whats", "telefone", "celular", "fone", "contato_tel",
        "telefone_celular", "telefone_whatsapp",
    ];
    private static readonly string[] EmailColumns = ["email", "e_mail", "mail", "correio"];
    private static readonly string[] CampaignColumns = ["campaign_name", "empreendimento", "campanha", "projeto"];
    private static readonly string[] RegionColumns = ["regiao", "bairro", "localizacao", "cidade", "zona", "interesse"];
    private static readonly string[] CampaignIdColumns = ["campaign_id"];
    private static readonly string[] StatusColumns = ["lead_status"];
    private static readonly string[] TypologyColumns = ["tipologia", "quartos", "tipo", "dormitorios", "unidade"];
    private static readonly string[] NotesColumns = ["observacoes", "observacao", "obs", "detalhes", "notas", "mensagem"];
    // Perguntas do formulário: o cabeçalho é o texto da pergunta, cortado; casa pelo começo.
    private static readonly string[] ObjectivePrefixes =
        ["qual_o_seu_objetivo", "tem_interesse_em_um_imovel_para", "finalidade", "objetivo"];
    private static readonly string[] IncomePrefixes =
    [
        "para_analise_de_financiamento", "qual_seu_valor_de_renda", "qual_a_sua_renda", "renda", "orcamento", "valor",
        "faixa", "preco", "budget",
    ];
    private static readonly string[] RecruitmentHints =
        ["vaga", "trabalhar", "trabalho", "estou_ciente", "ingressa", "qual_sua_idade", "curriculo"];
    private static readonly HashSet<string> StatusWords = ["ok", "created", "sim", "nao", "true", "false", "-"];

    public static IEnumerable<SpreadsheetTabReading> Read(IReadOnlyList<SpreadsheetTab> tabs) => tabs.Select(ReadTab);

    private static SpreadsheetTabReading ReadTab(SpreadsheetTab tab)
    {
        var rows = tab.Rows;
        var firstRow = rows.FirstOrDefault(r => !MetaAdsSheetReader.IsBlank(r));
        if (firstRow is null) return new SpreadsheetTabReading(tab.Name, [], null);
        if (IsRecruitment(tab)) return new SpreadsheetTabReading(tab.Name, [], "vagas de emprego");

        var header = new HeaderMap(firstRow);
        var headerIndex = rows.ToList().IndexOf(firstRow);
        var result = new List<MetaAdsSheetRow>();
        for (var i = header.IsValid ? headerIndex + 1 : headerIndex; i < rows.Count; i++)
        {
            if (MetaAdsSheetReader.IsBlank(rows[i])) continue;
            var row = header.IsValid ? header.Read(rows[i], i + 1) : ReadByContent(rows[i], i + 1);
            if (row is not null) result.Add(row);
        }
        return new SpreadsheetTabReading(tab.Name, result, null);
    }

    /// <summary>Formulário de contratação: pelo nome da aba, pelo cabeçalho ou pelas respostas das primeiras linhas.</summary>
    private static bool IsRecruitment(SpreadsheetTab tab)
    {
        var name = Key(tab.Name);
        if (name.Contains("contrat") || name.Contains("vaga")) return true;
        return tab.Rows.Take(6).SelectMany(r => r).Select(Key).Any(cell => RecruitmentHints.Any(cell.Contains));
    }

    /// <summary>
    /// Linha sem cabeçalho. Devolve null se não houver nenhum texto que pareça nome nem contato (lixo, totais, notas).
    /// </summary>
    private static MetaAdsSheetRow? ReadByContent(IReadOnlyList<string> cells, int rowNumber)
    {
        var values = cells.Select(c => c?.Trim() ?? "").ToList();
        // Telefone: de preferência o do Meta ("p:+55..."), que é o do formulário; senão o primeiro número de telefone.
        var phoneIndex = values.FindIndex(v => v.StartsWith("p:", StringComparison.OrdinalIgnoreCase) && PhoneCell().IsMatch(v));
        if (phoneIndex < 0) phoneIndex = values.FindIndex(v => PhoneCell().IsMatch(v));
        var emailIndex = values.FindIndex(v => MetaAdsSheetReader.NormalizeEmail(v) is not null);

        string? objective = values.FirstOrDefault(v => MetaAdsAnswers.Purpose(v) is not null && v.Length <= 40);
        string? income = values.FirstOrDefault(v => v.Contains("r$", StringComparison.OrdinalIgnoreCase));

        bool IsNameLike(int i) => i >= 0 && i < values.Count && i != phoneIndex && i != emailIndex &&
                                  LooksLikeName(values[i]) && values[i] != objective && values[i] != income;

        var nameIndex = phoneIndex > 0 && IsNameLike(phoneIndex - 1)
            ? phoneIndex - 1
            : Enumerable.Range(0, values.Count).FirstOrDefault(IsNameLike, -1);
        // Empreendimento/campanha: o texto restante, de preferência depois do telefone.
        var campaignIndex = Enumerable.Range(0, values.Count)
            .Where(i => i != nameIndex && IsNameLike(i))
            .OrderBy(i => i > phoneIndex ? 0 : 1)
            .FirstOrDefault(-1);

        if (nameIndex < 0 && phoneIndex < 0 && emailIndex < 0) return null;
        return new MetaAdsSheetRow(
            rowNumber,
            ExternalId: null,
            Name: nameIndex >= 0 ? CleanName(values[nameIndex]) : null,
            PhoneDigits: phoneIndex >= 0 ? MetaAdsSheetReader.ToPhoneDigits(StripPrefix(values[phoneIndex])) : null,
            Email: emailIndex >= 0 ? MetaAdsSheetReader.NormalizeEmail(values[emailIndex]) : null,
            CreatedTime: null,
            CampaignName: campaignIndex >= 0 ? CleanCampaign(values[campaignIndex]) : null,
            CampaignId: null,
            Objective: objective,
            Income: income);
    }

    private static bool LooksLikeName(string value) =>
        value.Length is > 0 and <= 120 && value.Any(char.IsLetter) && !StatusWords.Contains(Key(value)) &&
        !value.Contains("r$", StringComparison.OrdinalIgnoreCase) && MetaAdsSheetReader.NormalizeEmail(value) is null &&
        !value.StartsWith("p:", StringComparison.OrdinalIgnoreCase);

    private static string? CleanName(string value)
    {
        var name = MultipleSpaces().Replace(value, " ").Trim(' ', '.', '-', ',', '|');
        return name.Any(char.IsLetterOrDigit) ? name : null;
    }

    /// <summary>Anúncio duplicado no Meta ("APICE DOM CABRAL 4.0 — Cópia") conta como o mesmo empreendimento.</summary>
    private static string CleanCampaign(string value) =>
        MultipleSpaces().Replace(CopySuffix().Replace(value, ""), " ").Trim();

    private static string StripPrefix(string value) =>
        value.StartsWith("p:", StringComparison.OrdinalIgnoreCase) ? value[2..].Trim() : value;

    /// <summary>"Tem interesse em um imóvel para ?" → "tem_interesse_em_um_imovel_para".</summary>
    internal static string Key(string? value) =>
        value is null ? "" : NonAlphanumeric().Replace(MetaAdsSheetColumns.Normalize(value), "_").Trim('_');

    /// <summary>Colunas encontradas no cabeçalho da aba.</summary>
    private sealed class HeaderMap
    {
        private readonly int? _id, _created, _name, _phone, _email, _campaign, _region, _campaignId, _status, _objective,
            _income, _typology, _notes;

        public HeaderMap(IReadOnlyList<string> header)
        {
            var keys = header.Select(Key).ToList();
            int? Exact(string[] names) => names.Select(n => keys.IndexOf(n)).Where(i => i >= 0).Select(i => (int?)i).FirstOrDefault();
            int? Prefix(string[] names) =>
                names.Select(n => keys.FindIndex(k => k.StartsWith(n, StringComparison.Ordinal)))
                    .Where(i => i >= 0).Select(i => (int?)i).FirstOrDefault();

            _id = Exact(IdColumns);
            _created = Exact(CreatedColumns);
            _name = Exact(NameColumns);
            _phone = Exact(PhoneColumns);
            _email = Exact(EmailColumns);
            _campaign = Exact(CampaignColumns);
            _region = Exact(RegionColumns);
            _campaignId = Exact(CampaignIdColumns);
            _status = Exact(StatusColumns);
            _objective = Prefix(ObjectivePrefixes);
            _income = Prefix(IncomePrefixes);
            _typology = Exact(TypologyColumns);
            _notes = Exact(NotesColumns);
        }

        /// <summary>É cabeçalho quando tem a coluna de nome e a de telefone ou e-mail.</summary>
        public bool IsValid => _name is not null && (_phone is not null || _email is not null);

        public MetaAdsSheetRow Read(IReadOnlyList<string> cells, int rowNumber)
        {
            string? Cell(int? i) => i is { } at && at < cells.Count && !string.IsNullOrWhiteSpace(cells[at]) ? cells[at].Trim() : null;

            // Nas exportações do Meta, "lead_status" costuma guardar o empreendimento quando não é o status padrão.
            var status = Cell(_status);
            var campaign = Cell(_campaign) ?? Cell(_region) ?? (status is not null && !StatusWords.Contains(Key(status)) ? status : null);
            var notes = new List<string>();
            if (Cell(_typology) is { } typology) notes.Add($"Tipologia: {typology}.");
            if (Cell(_notes) is { } observation) notes.Add($"Observação: {observation}.");

            return new MetaAdsSheetRow(
                rowNumber,
                // Id como está na célula ("l:2716..."), igual à sincronização do Meta: a anti-duplicidade vale nos dois caminhos.
                ExternalId: Cell(_id),
                Name: Cell(_name) is { } name ? CleanName(name) : null,
                PhoneDigits: Cell(_phone) is { } phone ? MetaAdsSheetReader.ToPhoneDigits(StripPrefix(phone)) : null,
                Email: MetaAdsSheetReader.NormalizeEmail(Cell(_email)),
                CreatedTime: MetaAdsSheetReader.ParseDate(Cell(_created)),
                CampaignName: campaign is null ? null : CleanCampaign(campaign),
                CampaignId: Cell(_campaignId) is { } campaignId && campaignId.StartsWith("c:", StringComparison.OrdinalIgnoreCase)
                    ? campaignId[2..].Trim()
                    : Cell(_campaignId),
                Objective: Cell(_objective),
                Income: Cell(_income),
                Notes: notes.Count > 0 ? string.Join(" ", notes) : null);
        }
    }

    [GeneratedRegex(@"^(p:)?\s*\+?[\d\s().\-]{8,}$", RegexOptions.IgnoreCase)]
    private static partial Regex PhoneCell();

    [GeneratedRegex(@"[^a-z0-9]+")]
    private static partial Regex NonAlphanumeric();

    [GeneratedRegex(@"\s*[-–—]\s*c[óo]pia(\s*\d+)?\s*$", RegexOptions.IgnoreCase)]
    private static partial Regex CopySuffix();

    [GeneratedRegex(@"\s+")]
    private static partial Regex MultipleSpaces();
}
