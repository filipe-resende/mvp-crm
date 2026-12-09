using CrmApp.Domain.Common;

namespace CrmApp.Domain.Entities;

/// <summary>
/// Faixa do Minha Casa Minha Vida: renda familiar máxima, teto do imóvel (pela avaliação), teto opcional do
/// financiamento, taxa anual efetiva (%) e prazo máximo.
/// </summary>
public sealed record McmvBand(string Name, decimal MaxIncome, decimal PropertyCeiling, decimal? MaxFinancing,
    decimal AnnualRate, int MaxTermMonths);

/// <summary>Valores editáveis dos Parâmetros Caixa (percentuais e taxas em %, ex.: 0,5 = 0,5% a.m.).</summary>
public sealed record CaixaSettingsData(
    decimal PricePercent,
    decimal SacPercent,
    decimal SbpeAnnualRate,
    int SbpeMaxTermMonths,
    decimal ConstructionMonthlyRate,
    decimal PostConstructionMonthlyRate,
    decimal DefaultFinancedPercent,
    decimal MaxIncomeCommitment,
    IReadOnlyList<McmvBand> McmvBands);

/// <summary>
/// Parâmetros Caixa (Gerente): configuração única usada pelo montador para enquadrar o cliente e simular o
/// financiamento e o parcelamento da entrada.
/// </summary>
public sealed class CaixaSettings : Entity
{
    public const string SingletonId = "default";

    /// <summary>% da avaliação financiado no Price (padrão Caixa: 80%).</summary>
    public decimal PricePercent { get; private set; }
    /// <summary>% da avaliação financiado no SAC (padrão Caixa: 90%).</summary>
    public decimal SacPercent { get; private set; }
    public decimal SbpeAnnualRate { get; private set; }
    public int SbpeMaxTermMonths { get; private set; }
    /// <summary>Correção mensal das parcelas da entrada durante a obra (% a.m.).</summary>
    public decimal ConstructionMonthlyRate { get; private set; }
    /// <summary>Correção mensal das parcelas da entrada após a obra (% a.m.).</summary>
    public decimal PostConstructionMonthlyRate { get; private set; }
    /// <summary>Direta/Especial: % do valor de venda pago na entrega das chaves (sugestão inicial).</summary>
    public decimal DefaultFinancedPercent { get; private set; }
    /// <summary>Comprometimento máximo da renda com a parcela pós-chave (%).</summary>
    public decimal MaxIncomeCommitment { get; private set; }
    public List<McmvBand> McmvBands { get; private set; } = [];
    public DateTimeOffset UpdatedAt { get; private set; }

    private CaixaSettings() { }

    public CaixaSettings(CaixaSettingsData data, DateTimeOffset updatedAt) : base(SingletonId) => Update(data, updatedAt);

    public CaixaSettingsData ToData() => new(PricePercent, SacPercent, SbpeAnnualRate, SbpeMaxTermMonths,
        ConstructionMonthlyRate, PostConstructionMonthlyRate, DefaultFinancedPercent, MaxIncomeCommitment, McmvBands);

    public void Update(CaixaSettingsData data, DateTimeOffset updatedAt)
    {
        PricePercent = Percent(data.PricePercent, "% financiado no Price");
        SacPercent = Percent(data.SacPercent, "% financiado no SAC");
        DefaultFinancedPercent = Percent(data.DefaultFinancedPercent, "% pago na entrega das chaves");
        MaxIncomeCommitment = Percent(data.MaxIncomeCommitment, "comprometimento máximo da renda");
        SbpeAnnualRate = Rate(data.SbpeAnnualRate, "taxa anual do SBPE");
        SbpeMaxTermMonths = Term(data.SbpeMaxTermMonths, "prazo do SBPE");
        ConstructionMonthlyRate = Rate(data.ConstructionMonthlyRate, "correção durante a obra");
        PostConstructionMonthlyRate = Rate(data.PostConstructionMonthlyRate, "correção pós-obra");

        if (data.McmvBands.Count == 0) throw new DomainException("Cadastre ao menos uma faixa do MCMV.");
        McmvBands = data.McmvBands
            .Select(b => b with { Name = Guard.Required(b.Name, "nome da faixa") })
            .OrderBy(b => b.MaxIncome)
            .ToList();
        foreach (var band in McmvBands)
        {
            if (band.MaxIncome <= 0 || band.PropertyCeiling <= 0 || band.MaxFinancing <= 0)
                throw new DomainException($"{band.Name}: renda, teto do imóvel e teto do financiamento devem ser maiores que zero.");
            Rate(band.AnnualRate, $"taxa anual da {band.Name}");
            Term(band.MaxTermMonths, $"prazo da {band.Name}");
        }
        if (McmvBands.Select(b => b.MaxIncome).Distinct().Count() != McmvBands.Count)
            throw new DomainException("Duas faixas do MCMV não podem ter a mesma renda máxima.");
        UpdatedAt = updatedAt;
    }

    private static decimal Percent(decimal value, string field) =>
        value is > 0 and <= 100 ? value : throw new DomainException($"O {field} deve estar entre 0 e 100%.");

    private static decimal Rate(decimal value, string field) =>
        value is >= 0 and <= 100 ? value : throw new DomainException($"A {field} deve estar entre 0 e 100%.");

    private static int Term(int value, string field) =>
        value is > 0 and <= 600 ? value : throw new DomainException($"O {field} deve ser de 1 a 600 meses.");
}
