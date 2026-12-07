using System.Globalization;
using System.Text.RegularExpressions;
using CrmApp.Domain.Common;

namespace CrmApp.Domain.Entities;

/// <summary>
/// Meta mensal de VGV, visitas e pastas. <c>equipe</c>: uma por mês, definida pela gerência;
/// <c>individual</c>: uma por mês e por usuário.
/// </summary>
public sealed partial class Goal : Entity
{
    public const string TeamScope = "equipe";
    public const string IndividualScope = "individual";

    /// <summary>Mês de referência no formato aaaa-mm (ex.: 2026-12).</summary>
    public string Month { get; private set; } = string.Empty;
    public string Scope { get; private set; } = string.Empty;
    public string? UserId { get; private set; }
    public decimal VgvTarget { get; private set; }
    public int VisitsTarget { get; private set; }
    public int FoldersTarget { get; private set; }
    public DateTimeOffset UpdatedAt { get; private set; }

    private Goal() { }

    public Goal(string id, string month, string scope, string? userId, decimal vgvTarget, int visitsTarget,
        int foldersTarget, DateTimeOffset updatedAt) : base(id)
    {
        Month = EnsureMonth(month);
        Scope = Guard.OneOf(scope, Catalogs.GoalScopes, nameof(Scope));
        UserId = Scope == IndividualScope
            ? Guard.Required(userId, nameof(UserId))
            : userId is null ? null : throw new DomainException("A meta da equipe não pertence a um usuário.");
        SetTargets(vgvTarget, visitsTarget, foldersTarget, updatedAt);
    }

    public void SetTargets(decimal vgvTarget, int visitsTarget, int foldersTarget, DateTimeOffset updatedAt)
    {
        VgvTarget = vgvTarget >= 0 ? vgvTarget : throw new DomainException("A meta de VGV não pode ser negativa.");
        VisitsTarget = Guard.NotNegative(visitsTarget, nameof(VisitsTarget));
        FoldersTarget = Guard.NotNegative(foldersTarget, nameof(FoldersTarget));
        UpdatedAt = updatedAt;
    }

    /// <summary>Valida "aaaa-mm" e devolve o valor normalizado.</summary>
    public static string EnsureMonth(string? month)
    {
        if (month is null || !MonthPattern().IsMatch(month))
            throw new DomainException($"Mês '{month}' inválido. Use o formato aaaa-mm (ex.: 2026-12).");
        return month;
    }

    /// <summary>Primeiro instante do mês no fuso de Brasília.</summary>
    public static DateTimeOffset MonthStart(string month)
    {
        var date = DateTime.ParseExact(EnsureMonth(month), "yyyy-MM", CultureInfo.InvariantCulture);
        return new DateTimeOffset(date, Appointment.BusinessOffset);
    }

    [GeneratedRegex(@"^\d{4}-(0[1-9]|1[0-2])$")]
    private static partial Regex MonthPattern();
}
