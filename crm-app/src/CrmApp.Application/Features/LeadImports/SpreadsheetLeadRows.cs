using System.Text.RegularExpressions;
using CrmApp.Application.Abstractions.Services;
using CrmApp.Application.Features.MetaAds;

namespace CrmApp.Application.Features.LeadImports;

/// <summary>Como as colunas de uma aba foram identificadas.</summary>
internal enum TabHeader
{
    /// <summary>Sem cabeçalho: cada linha é lida pelo conteúdo das células.</summary>
    None,
    /// <summary>Cabeçalho do Meta sem uma coluna conhecida de nome ou contato: o que falta vem do conteúdo.</summary>
    Partial,
    /// <summary>Cabeçalho com as colunas de nome e telefone/e-mail.</summary>
    Complete,
}

/// <summary>Leitura de uma aba: as linhas com dados e, se a aba foi ignorada, o motivo.</summary>
internal sealed record SpreadsheetTabReading(string Tab, IReadOnlyList<MetaAdsSheetRow> Rows, string? SkippedReason,
    TabHeader Header, IReadOnlyList<string> FirstRow, IReadOnlyList<string> MissingColumns)
{
    /// <summary>
    /// A aba é de leads? Com o cabeçalho completo, sempre; sem ele, só se pelo menos metade das linhas tiver nome e
    /// contato (resumos, painéis e anotações com um telefone solto ficam de fora da sincronização automática).
    /// </summary>
    public bool IsLeadTab => SkippedReason is null &&
        (Header == TabHeader.Complete || (Rows.Count > 0 && Rows.Count(r => r.IsValid) * 2 >= Rows.Count));
}

/// <summary>
/// Interpreta as abas de uma planilha: a enviada em "Importar Leads" e a do Google lida pela sincronização.
/// <list type="bullet">
/// <item>Com cabeçalho: colunas pelo <b>nome</b> (exportação do Meta Ads e os apelidos em português da tela), sem
/// diferença de maiúsculas, acentos, espaços ou pontuação.</item>
/// <item>Sem cabeçalho (abas coladas à mão): cada célula pelo conteúdo: telefone <c>p:+55...</c>, renda <c>r$...</c>,
/// moradia/investimento, id (<c>l:</c>), campanha (<c>c:</c>) e data do Meta; o nome é o texto logo antes do telefone,
/// salvo se outra coluna da aba variar bem mais (ver <see cref="InferNameColumn"/>), e o empreendimento, o texto restante.</item>
/// <item>Cabeçalho do Meta sem coluna conhecida de nome ou contato: as colunas conhecidas pelo nome, o resto pelo conteúdo.</item>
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
        "numero_do_whatsapp", "phone_number", "whatsapp", "whats", "telefone", "celular", "fone", "contato_tel",
        "telefone_celular", "telefone_whatsapp", "work_phone_number",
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
    private static readonly HashSet<string> StatusWords = ["ok", "created", "sim", "nao", "true", "false", "-", "fb", "ig"];
    /// <summary>Colunas técnicas da exportação do Meta: duas delas na primeira linha já indicam um cabeçalho.</summary>
    private static readonly HashSet<string> MetaColumns =
    [
        "id", "lead_id", "created_time", "ad_id", "ad_name", "adset_id", "adset_name", "campaign_id", "campaign_name",
        "form_id", "form_name", "is_organic", "platform", "lead_status",
    ];

    public static IEnumerable<SpreadsheetTabReading> Read(IReadOnlyList<SpreadsheetTab> tabs) => tabs.Select(ReadTab);

    private static SpreadsheetTabReading ReadTab(SpreadsheetTab tab)
    {
        var rows = tab.Rows;
        var headerIndex = 0;
        while (headerIndex < rows.Count && MetaAdsSheetReader.IsBlank(rows[headerIndex])) headerIndex++;
        if (headerIndex == rows.Count) return new SpreadsheetTabReading(tab.Name, [], null, TabHeader.None, [], []);

        var firstRow = rows[headerIndex];
        var header = new HeaderMap(firstRow);
        var kind = header.IsValid ? TabHeader.Complete
            : firstRow.Select(Key).Count(MetaColumns.Contains) >= 2 ? TabHeader.Partial
            : TabHeader.None;
        IReadOnlyList<string> missing = kind == TabHeader.None ? [] : header.Missing;
        if (IsRecruitment(tab)) return new SpreadsheetTabReading(tab.Name, [], "vagas de emprego", kind, firstRow, missing);

        var data = Enumerable.Range(0, rows.Count)
            .Skip(kind == TabHeader.None ? headerIndex : headerIndex + 1)
            .Where(i => !MetaAdsSheetReader.IsBlank(rows[i]))
            .ToList();
        var nameColumn = kind == TabHeader.Complete ? null : InferNameColumn(data.Select(i => new RowContent(rows[i])).ToList());
        var result = new List<MetaAdsSheetRow>();
        foreach (var i in data)
        {
            var row = kind switch
            {
                TabHeader.Complete => header.Read(rows[i], i + 1),
                TabHeader.Partial => Merge(header.Read(rows[i], i + 1), ReadByContent(rows[i], i + 1, nameColumn)),
                _ => ReadByContent(rows[i], i + 1, nameColumn),
            };
            if (row is not null) result.Add(row);
        }
        return new SpreadsheetTabReading(tab.Name, result, null, kind, firstRow, missing);
    }

    /// <summary>O que o cabeçalho identificou vale; o que ele não tem vem do conteúdo da linha.</summary>
    private static MetaAdsSheetRow Merge(MetaAdsSheetRow byHeader, MetaAdsSheetRow? byContent) =>
        byContent is null
            ? byHeader
            : byHeader with
            {
                ExternalId = byHeader.ExternalId ?? byContent.ExternalId,
                Name = byHeader.Name ?? byContent.Name,
                PhoneDigits = byHeader.PhoneDigits ?? byContent.PhoneDigits,
                Email = byHeader.Email ?? byContent.Email,
                CreatedTime = byHeader.CreatedTime ?? byContent.CreatedTime,
                CampaignName = byHeader.CampaignName ?? byContent.CampaignName,
                CampaignId = byHeader.CampaignId ?? byContent.CampaignId,
                Objective = byHeader.Objective ?? byContent.Objective,
                Income = byHeader.Income ?? byContent.Income,
            };

    /// <summary>Formulário de contratação: pelo nome da aba, pelo cabeçalho ou pelas respostas das primeiras linhas.</summary>
    private static bool IsRecruitment(SpreadsheetTab tab)
    {
        var name = Key(tab.Name);
        if (name.Contains("contrat") || name.Contains("vaga")) return true;
        return tab.Rows.Take(6).SelectMany(r => r).Select(Key)
            .Any(cell => !ParkingSpaces().IsMatch(cell) && RecruitmentHints.Any(cell.Contains));
    }

    /// <summary>O que cada célula de uma linha sem cabeçalho parece ser.</summary>
    private sealed class RowContent
    {
        public RowContent(IReadOnlyList<string> cells)
        {
            Values = cells.Select(c => c?.Trim() ?? "").ToList();
            // Telefone: de preferência o do Meta ("p:+55..."), que é o do formulário; senão o primeiro telefone válido
            // (datas e ids também são só dígitos) e, por último, o primeiro número com cara de telefone.
            PhoneIndex = Values.FindIndex(v => v.StartsWith("p:", StringComparison.OrdinalIgnoreCase) && PhoneCell().IsMatch(v));
            if (PhoneIndex < 0)
                PhoneIndex = Values.FindIndex(v => PhoneCell().IsMatch(v) && MetaAdsSheetReader.ToPhoneDigits(v) is not null);
            if (PhoneIndex < 0) PhoneIndex = Values.FindIndex(v => PhoneCell().IsMatch(v));
            EmailIndex = Values.FindIndex(v => MetaAdsSheetReader.NormalizeEmail(v) is not null);
            Objective = Values.FirstOrDefault(v => MetaAdsAnswers.Purpose(v) is not null && v.Length <= 40);
            Income = Values.FirstOrDefault(v => v.Contains("r$", StringComparison.OrdinalIgnoreCase));
            NameIndex = FindName();
        }

        public List<string> Values { get; }
        public int PhoneIndex { get; }
        public int EmailIndex { get; }
        public string? Objective { get; }
        public string? Income { get; }
        /// <summary>Onde o nome parece estar, olhando só esta linha (-1 se não houver).</summary>
        public int NameIndex { get; }

        public bool IsNameLike(int i) => i >= 0 && i < Values.Count && i != PhoneIndex && i != EmailIndex &&
                                         LooksLikeName(Values[i]) && Values[i] != Objective && Values[i] != Income;

        /// <summary>Posição da célula com o prefixo do Meta ("l:" id do lead, "c:" campanha) ou -1.</summary>
        public int MetaIdIndex(string prefix) =>
            Values.FindIndex(v => MetaIdCell().IsMatch(v) && v.StartsWith(prefix, StringComparison.OrdinalIgnoreCase));

        private int FindName()
        {
            if (PhoneIndex > 0 && IsNameLike(PhoneIndex - 1)) return PhoneIndex - 1;
            // Exportação do Meta: antes do nome vêm anúncio, campanha e formulário; o nome fica junto do contato.
            if (MetaIdIndex("l:") >= 0)
            {
                var contact = PhoneIndex >= 0 ? PhoneIndex : EmailIndex;
                if (contact != EmailIndex + 1 && IsNameLike(contact + 1)) return contact + 1;
                for (var i = contact - 1; i >= 0; i--)
                    if (IsNameLike(i)) return i;
            }
            return Enumerable.Range(0, Values.Count).FirstOrDefault(IsNameLike, -1);
        }
    }

    /// <summary>
    /// Coluna do nome numa aba sem cabeçalho, quando não é a que cada linha sugere: nomes quase não se repetem, cidades,
    /// campanhas e respostas sim ("nome, cidade, telefone"). Só troca se a outra coluna variar bem mais; null = segue a
    /// sugestão de cada linha.
    /// </summary>
    private static int? InferNameColumn(List<RowContent> rows)
    {
        var suggested = rows.Where(r => r.NameIndex >= 0).GroupBy(r => r.NameIndex).MaxBy(g => g.Count())?.Key;
        if (suggested is null) return null;

        int Distinct(int column) => rows.Where(r => r.IsNameLike(column)).Select(r => Key(r.Values[column])).Distinct().Count();
        var best = Enumerable.Range(0, rows.Max(r => r.Values.Count))
            .Select(column => (Column: column, Count: Distinct(column)))
            .MaxBy(c => c.Count);
        return best.Count >= 3 && best.Count * 2 >= Distinct(suggested.Value) * 3 ? best.Column : null;
    }

    /// <summary>
    /// Linha sem cabeçalho. Devolve null se não houver nenhum texto que pareça nome nem contato (lixo, totais, notas).
    /// </summary>
    private static MetaAdsSheetRow? ReadByContent(IReadOnlyList<string> cells, int rowNumber, int? nameColumn)
    {
        var row = new RowContent(cells);
        var values = row.Values;
        int phoneIndex = row.PhoneIndex, emailIndex = row.EmailIndex;
        var nameIndex = nameColumn is { } column && row.IsNameLike(column) ? column : row.NameIndex;
        if (nameIndex < 0 && phoneIndex < 0 && emailIndex < 0) return null;

        // Empreendimento/campanha: no Meta, o texto ao lado do id da campanha; senão o texto restante, de preferência
        // depois do telefone.
        var campaignIdIndex = row.MetaIdIndex("c:");
        var campaignIndex = campaignIdIndex >= 0
            ? campaignIdIndex + 1 != nameIndex && row.IsNameLike(campaignIdIndex + 1) ? campaignIdIndex + 1 : -1
            : Enumerable.Range(0, values.Count)
                .Where(i => i != nameIndex && row.IsNameLike(i))
                .OrderBy(i => i > phoneIndex ? 0 : 1)
                .FirstOrDefault(-1);
        var leadIdIndex = row.MetaIdIndex("l:");

        return new MetaAdsSheetRow(
            rowNumber,
            ExternalId: leadIdIndex >= 0 ? values[leadIdIndex] : null,
            Name: nameIndex >= 0 ? CleanName(values[nameIndex]) : null,
            PhoneDigits: phoneIndex >= 0 ? MetaAdsSheetReader.ToPhoneDigits(StripPrefix(values[phoneIndex])) : null,
            Email: emailIndex >= 0 ? MetaAdsSheetReader.NormalizeEmail(values[emailIndex]) : null,
            CreatedTime: MetaAdsSheetReader.ParseDate(values.FirstOrDefault(v => MetaDateCell().IsMatch(v))),
            CampaignName: campaignIndex >= 0 ? CleanCampaign(values[campaignIndex]) : null,
            CampaignId: campaignIdIndex >= 0 ? values[campaignIdIndex][2..] : null,
            Objective: row.Objective,
            Income: row.Income);
    }

    private static bool LooksLikeName(string value) =>
        value.Length is > 0 and <= 120 && value.Any(char.IsLetter) && !StatusWords.Contains(Key(value)) &&
        !value.Contains("r$", StringComparison.OrdinalIgnoreCase) && MetaAdsSheetReader.NormalizeEmail(value) is null &&
        !value.StartsWith("p:", StringComparison.OrdinalIgnoreCase) && !MetaIdCell().IsMatch(value) &&
        !MetaDateCell().IsMatch(value);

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

        /// <summary>Informações sem coluna no cabeçalho (o nome da coluna no Meta, para o registro e o teste).</summary>
        public IReadOnlyList<string> Missing =>
            new (string Column, int? Index)[]
            {
                ("full_name", _name), ("phone_number", _phone), ("email", _email), ("campaign_name", _campaign ?? _region),
                ("qual_o_seu_objetivo_?", _objective), ("para_analise_de_financiamento", _income),
            }.Where(c => c.Index is null).Select(c => c.Column).ToList();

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

    /// <summary>Ids da exportação do Meta: lead, anúncio, conjunto, campanha e formulário.</summary>
    [GeneratedRegex(@"^(l|ag|as|c|f):\d+$", RegexOptions.IgnoreCase)]
    private static partial Regex MetaIdCell();

    /// <summary>"2026-08-21T09:22:50-05:00".</summary>
    [GeneratedRegex(@"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}")]
    private static partial Regex MetaDateCell();

    /// <summary>Vaga de garagem ("2 vagas", "3 quartos e vaga"), não de emprego.</summary>
    [GeneratedRegex(@"garag|quarto|\d_vaga")]
    private static partial Regex ParkingSpaces();

    [GeneratedRegex(@"[^a-z0-9]+")]
    private static partial Regex NonAlphanumeric();

    [GeneratedRegex(@"\s*[-–—]\s*c[óo]pia(\s*\d+)?\s*$", RegexOptions.IgnoreCase)]
    private static partial Regex CopySuffix();

    [GeneratedRegex(@"\s+")]
    private static partial Regex MultipleSpaces();
}
