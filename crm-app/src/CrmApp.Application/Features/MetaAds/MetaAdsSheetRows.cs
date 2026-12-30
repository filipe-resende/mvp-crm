using System.Globalization;
using System.Text.RegularExpressions;

namespace CrmApp.Application.Features.MetaAds;

/// <summary>Uma linha de planilha (Meta Ads ou enviada no upload) ou de texto já interpretada (sem regras de banco).</summary>
internal sealed record MetaAdsSheetRow(
    int RowNumber,
    string? ExternalId,
    string? Name,
    string? PhoneDigits,
    string? Email,
    DateTimeOffset? CreatedTime,
    string? CampaignName,
    string? CampaignId,
    string? Objective,
    string? Income,
    string? Notes = null)
{
    /// <summary>Dá para criar o lead: tem nome e telefone ou e-mail.</summary>
    public bool IsValid => Name is not null && (PhoneDigits is not null || Email is not null);
}

/// <summary>
/// Conversões das células comuns às importações (planilha do Google, arquivo enviado e texto): telefone, e-mail e data.
/// A leitura das abas fica em <see cref="LeadImports.SpreadsheetLeadRows"/>.
/// </summary>
internal static partial class MetaAdsSheetReader
{
    public static bool IsBlank(IReadOnlyList<string> cells) => cells.All(string.IsNullOrWhiteSpace);

    /// <summary>Dígitos nacionais (DDD + número), sem o 55; null se não for um telefone brasileiro válido.</summary>
    public static string? ToPhoneDigits(string? value)
    {
        if (value is null) return null;
        var digits = new string(value.Where(char.IsDigit).ToArray());
        if (digits.Length > 11 && digits.StartsWith("55")) digits = digits[2..];
        // Prefixo de operadora antigo: "031991769199" → "31991769199".
        if (digits.Length is 11 or 12 && digits[0] == '0') digits = digits[1..];
        return digits.Length == 10 || (digits.Length == 11 && digits[2] == '9') ? digits : null;
    }

    /// <summary>"(31) 99812-4410" (celular) ou "(31) 3224-0000" (fixo), a mesma máscara do crm-web.</summary>
    public static string FormatPhone(string digits)
    {
        var number = digits[2..];
        var split = number.Length > 8 ? 5 : 4;
        return $"({digits[..2]}) {number[..split]}-{number[split..]}";
    }

    internal static string? NormalizeEmail(string? value)
    {
        if (value is null) return null;
        var email = value.Trim().ToLowerInvariant();
        return EmailPattern().IsMatch(email) && email.Length <= 254 ? email : null;
    }

    /// <summary>Aceita ISO 8601 com ou sem ":" no fuso (o Meta grava "2026-12-05T13:15:01+0000").</summary>
    internal static DateTimeOffset? ParseDate(string? value)
    {
        if (value is null) return null;
        var iso = OffsetWithoutColon().Replace(value, "$1:$2");
        return DateTimeOffset.TryParse(iso, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var date)
            ? date
            : DateTimeOffset.TryParse(value, CultureInfo.GetCultureInfo("pt-BR"), DateTimeStyles.AssumeLocal, out date)
                ? date
                : null;
    }

    [GeneratedRegex(@"^[^\s@]+@[^\s@]+\.[^\s@]+$")]
    private static partial Regex EmailPattern();

    [GeneratedRegex(@"([+-]\d{2})(\d{2})$")]
    private static partial Regex OffsetWithoutColon();
}

/// <summary>Conversões das respostas do formulário para os campos do lead.</summary>
internal static partial class MetaAdsAnswers
{
    /// <summary>"Morar" / "Moradia" → moradia; "Investir" / "Investimento" → investimento.</summary>
    public static string? Purpose(string? objective)
    {
        if (objective is null) return null;
        var text = MetaAdsSheetColumns.Normalize(objective);
        if (text.Contains("invest")) return "investimento";
        return text.Contains("morar") || text.Contains("moradia") || text.Contains("residir") || text.Contains("propri")
            ? "moradia"
            : null;
    }

    /// <summary>
    /// Faixa de renda (ids de <c>incomeRanges</c>) a partir da resposta livre: usa o maior valor citado
    /// ("R$ 4.000 a R$ 6.000" → 6.000; "acima de 10 mil" → 10.001). Null se não houver número.
    /// </summary>
    public static string? IncomeRangeId(string? answer)
    {
        if (answer is null) return null;
        var text = MetaAdsSheetColumns.Normalize(answer);
        var hasThousandWord = ThousandWord().IsMatch(text);
        decimal? highest = null;
        foreach (Match match in Number().Matches(text))
        {
            // "4.000" / "4.000,00" / "4000" / "4,5 mil"
            var raw = match.Value;
            var normalized = raw.Contains(',') ? raw.Replace(".", "").Replace(',', '.') : raw.Replace(".", "");
            if (!decimal.TryParse(normalized, NumberStyles.Number, CultureInfo.InvariantCulture, out var value)) continue;
            if (hasThousandWord && value < 1000) value *= 1000;
            if (highest is null || value > highest) highest = value;
        }
        if (highest is null || highest <= 0) return null;
        var income = text.Contains("acima") || text.Contains("mais de") ? highest.Value + 1 : highest.Value;

        return income switch
        {
            <= 8000 => "1000-8000",
            <= 12000 => "9000-12000",
            <= 17000 => "13000-17000",
            <= 22000 => "17000-22000",
            _ => "23000-plus",
        };
    }

    [GeneratedRegex(@"\d[\d.]*(,\d+)?")]
    private static partial Regex Number();

    [GeneratedRegex(@"\bmil\b")]
    private static partial Regex ThousandWord();
}
