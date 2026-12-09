using System.Text.RegularExpressions;
using CrmApp.Domain.Common;

namespace CrmApp.Domain.Entities;

/// <summary>Sinal da entrada (até 3 por proposta). <see cref="Month"/> no formato "aaaa-mm".</summary>
public sealed record ProposalSignal(decimal Value, string? Month, bool Annual);

/// <summary>
/// Entradas da simulação de pagamento do montador. Os valores calculados (financiamento, entrada, parcelas) não são
/// gravados: o crm-web recalcula com os Parâmetros Caixa vigentes, como faz o modelo.
/// </summary>
/// <param name="Program">Caixa: <c>mcmv</c> ou <c>sbpe</c>. Nulo nas outras tabelas.</param>
/// <param name="Amortization">Caixa: <c>price</c> (80%) ou <c>sac</c> (90%). Nulo nas outras tabelas.</param>
/// <param name="ClientIncome">Caixa, uso interno: renda do cliente (não vai para o documento do cliente).</param>
/// <param name="AppraisalValue">Caixa, uso interno: valor de avaliação do imóvel.</param>
/// <param name="FinancedPercent">Direta/Especial: % do valor de venda pago na entrega das chaves.</param>
/// <param name="ActValue">Valor de ato no contrato.</param>
/// <param name="DeliveryForecast">Previsão de entrega ("aaaa-mm").</param>
/// <param name="InstallmentCount">Prazo do parcelamento da entrada (1 a 84).</param>
/// <param name="ConstructionMonths">Quantas dessas parcelas caem durante a obra.</param>
/// <param name="InstallmentStart"><c>auto</c>, <c>contrato</c> ou <c>personalizada</c>.</param>
/// <param name="InstallmentStartMonth">Mês de início quando <c>personalizada</c> ("aaaa-mm").</param>
public sealed record ProposalSimulation(
    string? Program,
    string? Amortization,
    decimal? ClientIncome,
    decimal? AppraisalValue,
    decimal? FinancedPercent,
    decimal ActValue,
    string? DeliveryForecast,
    IReadOnlyList<ProposalSignal> Signals,
    int InstallmentCount,
    int ConstructionMonths,
    string InstallmentStart,
    string? InstallmentStartMonth)
{
    public const int MaxSignals = 3;
    public const int MaxInstallments = 84;

    private static readonly Regex MonthPattern = new(@"^\d{4}-(0[1-9]|1[0-2])$", RegexOptions.Compiled);

    /// <summary>Valida as regras do modelo para a tabela escolhida e devolve a simulação normalizada.</summary>
    public ProposalSimulation Validated(string table)
    {
        var isCaixa = table == Proposal.CaixaTable;
        if (isCaixa)
        {
            Guard.OneOf(Program ?? string.Empty, Catalogs.FinancingPrograms, nameof(Program));
            Guard.OneOf(Amortization ?? string.Empty, Catalogs.AmortizationSystems, nameof(Amortization));
        }
        else if (FinancedPercent is null or < 0 or > 100)
        {
            throw new DomainException("Informe o percentual pago na entrega das chaves (0 a 100%).");
        }

        foreach (var (value, name) in new[] { (ClientIncome, "renda do cliente"), (AppraisalValue, "valor de avaliação") })
            if (value < 0) throw new DomainException($"O {name} não pode ser negativo.");
        if (ActValue < 0) throw new DomainException("O valor de ato não pode ser negativo.");

        if (Signals.Count > MaxSignals) throw new DomainException($"A proposta aceita no máximo {MaxSignals} sinais.");
        if (Signals.Any(s => s.Value <= 0)) throw new DomainException("Cada sinal deve ter valor maior que zero.");
        if (Signals.Any(s => !IsMonth(s.Month))) throw new DomainException("Informe o mês/ano de cada sinal.");

        if (InstallmentCount is < 1 or > MaxInstallments)
            throw new DomainException($"O prazo do parcelamento da entrada deve ser de 1 a {MaxInstallments} meses.");
        if (ConstructionMonths < 0 || ConstructionMonths > InstallmentCount)
            throw new DomainException("Os meses de obra devem estar entre 0 e o prazo do parcelamento.");

        Guard.OneOf(InstallmentStart, Catalogs.InstallmentStarts, nameof(InstallmentStart));
        if (InstallmentStart == "personalizada" && !IsMonth(InstallmentStartMonth))
            throw new DomainException("Informe o mês de início do parcelamento.");
        if (DeliveryForecast is not null && !IsMonth(DeliveryForecast))
            throw new DomainException("A previsão de entrega deve estar no formato aaaa-mm.");

        return this with
        {
            Program = isCaixa ? Program : null,
            Amortization = isCaixa ? Amortization : null,
            ClientIncome = isCaixa ? ClientIncome : null,
            AppraisalValue = isCaixa ? AppraisalValue : null,
            FinancedPercent = isCaixa ? null : FinancedPercent,
            InstallmentStartMonth = InstallmentStart == "personalizada" ? InstallmentStartMonth : null,
            Signals = Signals.ToList(),
        };
    }

    private static bool IsMonth(string? value) => value is not null && MonthPattern.IsMatch(value);
}

/// <summary>Cenário comparativo da proposta (até 3). Os valores são editáveis, como no modelo.</summary>
public sealed record ProposalScenario(
    string Title,
    string? Highlight,
    decimal? DownPayment,
    decimal? Financing,
    string? DownPaymentDetail,
    decimal? PostKeyInstallment,
    string System,
    string? Note)
{
    public const int MaxScenarios = 3;

    public ProposalScenario Validated()
    {
        Guard.Required(Title, "Título do cenário");
        Guard.OneOf(System, Catalogs.AmortizationSystems, nameof(System));
        if (DownPayment < 0 || Financing < 0 || PostKeyInstallment < 0)
            throw new DomainException("Os valores do cenário não podem ser negativos.");
        return this with { Title = Title.Trim() };
    }
}

/// <summary>Imagem opcional da proposta (planta, fachada, render), guardada como data URL já redimensionada.</summary>
public sealed class ProposalImage : Entity
{
    public const int MaxImages = 6;
    public const int MaxDataUrlLength = 3_000_000;
    private static readonly string[] AllowedPrefixes =
        ["data:image/jpeg;base64,", "data:image/png;base64,", "data:image/webp;base64,"];

    public string ProposalId { get; private set; } = string.Empty;
    public int Position { get; private set; }
    public string FileName { get; private set; } = string.Empty;
    public string DataUrl { get; private set; } = string.Empty;

    private ProposalImage() { }

    public ProposalImage(string id, string proposalId, int position, string fileName, string dataUrl) : base(id)
    {
        ProposalId = proposalId;
        Position = position;
        FileName = string.IsNullOrWhiteSpace(fileName) ? $"imagem-{position + 1}" : fileName.Trim();
        if (!AllowedPrefixes.Any(dataUrl.StartsWith))
            throw new DomainException("Formatos aceitos: JPG, PNG ou WEBP.");
        DataUrl = dataUrl.Length <= MaxDataUrlLength
            ? dataUrl
            : throw new DomainException("Imagem grande demais: envie imagens de até 2 MB.");
    }
}
