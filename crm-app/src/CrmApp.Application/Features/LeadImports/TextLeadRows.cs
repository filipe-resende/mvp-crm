using System.Text.RegularExpressions;
using CrmApp.Application.Features.MetaAds;

namespace CrmApp.Application.Features.LeadImports;

/// <summary>
/// Interpreta o texto colado em "Texto Inteligente": um lead por linha ("Maria Silva - (31) 9 9888-7766 - 3 quartos
/// Savassi até R$ 650 mil"), ou o nome numa linha e o telefone na seguinte (cartão de contato / lista do WhatsApp).
/// O cabeçalho das mensagens exportadas do WhatsApp ("[09/12/2026 10:15] Fulano:") é descartado.
/// </summary>
internal static partial class TextLeadRows
{
    public static IReadOnlyList<MetaAdsSheetRow> Read(string content)
    {
        var rows = new List<MetaAdsSheetRow>();
        string? pendingName = null;
        var lines = content.Replace("\r", "").Split('\n');
        for (var i = 0; i < lines.Length; i++)
        {
            var line = WhatsAppHeader().Replace(lines[i], "").Trim();
            if (line.Length == 0)
            {
                pendingName = null;
                continue;
            }

            var phoneMatch = Phone().Matches(line).FirstOrDefault(m => MetaAdsSheetReader.ToPhoneDigits(m.Value) is not null);
            var emailMatch = Email().Match(line);
            if (phoneMatch is null && !emailMatch.Success)
            {
                // Linha só com texto: pode ser o nome do lead cujo telefone vem na linha seguinte.
                pendingName = LooksLikeName(line) ? line : null;
                continue;
            }

            var firstContact = new[] { phoneMatch?.Index, emailMatch.Success ? emailMatch.Index : null }
                .Where(x => x is not null).Min()!.Value;
            var name = Clean(line[..firstContact]);
            var rest = line[firstContact..];
            if (phoneMatch is not null) rest = rest.Replace(phoneMatch.Value, " ");
            if (emailMatch.Success) rest = rest.Replace(emailMatch.Value, " ");
            var details = Clean(rest);
            if (string.IsNullOrEmpty(name))
            {
                name = pendingName;
            }
            else if (pendingName is not null && !LooksLikeName(name))
            {
                details = Clean($"{name} {details}");
                name = pendingName;
            }
            pendingName = null;

            rows.Add(new MetaAdsSheetRow(
                RowNumber: i + 1,
                ExternalId: null,
                Name: string.IsNullOrEmpty(name) ? null : Truncate(name, 200),
                PhoneDigits: phoneMatch is null ? null : MetaAdsSheetReader.ToPhoneDigits(phoneMatch.Value),
                Email: emailMatch.Success ? MetaAdsSheetReader.NormalizeEmail(emailMatch.Value) : null,
                CreatedTime: null,
                CampaignName: null,
                CampaignId: null,
                // Só a finalidade; valores (orçamento, renda) ficam nos detalhes, sem virar faixa de renda.
                Objective: MetaAdsAnswers.Purpose(details),
                Income: null,
                Notes: string.IsNullOrEmpty(details) ? null : $"Detalhes: {details}."));
        }
        return rows;
    }

    private static bool LooksLikeName(string value) =>
        value.Length is > 1 and <= 80 && value.Count(char.IsLetter) >= 2 && !value.Any(char.IsDigit);

    private static string Clean(string value) =>
        MultipleSpaces().Replace(value, " ").Trim(' ', '-', '–', '—', ',', ';', ':', '|', '/', '.', '*', '•');

    private static string Truncate(string value, int max) => value.Length <= max ? value : value[..max];

    /// <summary>"+55 (31) 9 9888-7766", "31991112233", "(31) 3224-0000"...</summary>
    [GeneratedRegex(@"(\+?55[\s.\-]*)?\(?\d{2}\)?[\s.\-]*9?[\s.\-]*\d{4}[\s.\-]*\d{4}")]
    private static partial Regex Phone();

    [GeneratedRegex(@"[^\s@,;<>()]+@[^\s@,;<>()]+\.[a-zA-Z]{2,}")]
    private static partial Regex Email();

    [GeneratedRegex(@"^\[?\d{1,2}/\d{1,2}/\d{2,4},?\s+\d{1,2}:\d{2}(:\d{2})?\]?\s*(-\s*)?[^:]{1,60}:\s*")]
    private static partial Regex WhatsAppHeader();

    [GeneratedRegex(@"\s+")]
    private static partial Regex MultipleSpaces();
}
