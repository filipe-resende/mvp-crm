namespace CrmApp.Domain.Common;

internal static class Guard
{
    public static string Required(string? value, string field)
    {
        if (string.IsNullOrWhiteSpace(value)) throw new DomainException($"O campo '{field}' é obrigatório.");
        return value.Trim();
    }

    public static string OneOf(string value, IReadOnlyCollection<string> allowed, string field)
    {
        if (!allowed.Contains(value))
            throw new DomainException($"Valor '{value}' inválido para '{field}'. Permitidos: {string.Join(", ", allowed)}.");
        return value;
    }

    public static string? OneOfOrNull(string? value, IReadOnlyCollection<string> allowed, string field) =>
        value is null ? null : OneOf(value, allowed, field);

    public static int NotNegative(int value, string field)
    {
        if (value < 0) throw new DomainException($"O campo '{field}' não pode ser negativo.");
        return value;
    }
}
