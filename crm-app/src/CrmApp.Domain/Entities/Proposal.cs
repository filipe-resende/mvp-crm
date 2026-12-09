using CrmApp.Domain.Common;

namespace CrmApp.Domain.Entities;

/// <summary>Dados editáveis de uma proposta comercial (usados na criação e na atualização).</summary>
public sealed record ProposalData(
    string Table,
    string? LaunchId,
    string? DevelopmentName,
    string Unit,
    string? Typology,
    string? ParkingSpaces,
    string? LeadId,
    string? ClientName,
    string? ClientPhone,
    string BrokerId,
    decimal? ListPrice,
    decimal SalePrice,
    bool ItbiBonus,
    string? Notes,
    ProposalSimulation? Simulation = null,
    IReadOnlyList<ProposalScenario>? Scenarios = null);

/// <summary>
/// Proposta comercial de uma unidade para um cliente, em uma tabela de pagamento (Caixa, Direta ou Especial).
/// O empreendimento é um lançamento cadastrado (<see cref="LaunchId"/>) ou um nome livre; o cliente é um lead
/// (<see cref="LeadId"/>) ou nome/telefone livres. Quando há vínculo, o texto livre não é guardado: o nome vem
/// do cadastro, sem duplicar dados.
/// </summary>
public sealed class Proposal : Entity
{
    public const string CaixaTable = "caixa";

    public string Table { get; private set; } = string.Empty;
    public string Status { get; private set; } = string.Empty;
    public string? LaunchId { get; private set; }
    public string? DevelopmentName { get; private set; }
    /// <summary>Identificação da unidade (ex.: "Torre B — Apto 804", "A definir").</summary>
    public string Unit { get; private set; } = string.Empty;
    /// <summary>Tipologia / descrição da unidade (ex.: "3 Quartos com Suíte • 74,50 m²").</summary>
    public string? Typology { get; private set; }
    /// <summary>Vagas de garagem em texto (ex.: "2 Vagas Cobertas (G1-42 e G1-43)").</summary>
    public string? ParkingSpaces { get; private set; }
    public string? LeadId { get; private set; }
    public string? ClientName { get; private set; }
    public string? ClientPhone { get; private set; }
    /// <summary>Corretor responsável pela proposta ("Criado por").</summary>
    public string BrokerId { get; private set; } = string.Empty;
    /// <summary>Valor de tabela ("De R$ ..."). A diferença para <see cref="SalePrice"/> é o desconto concedido.</summary>
    public decimal? ListPrice { get; private set; }
    public decimal SalePrice { get; private set; }
    /// <summary>ITBI + registro bonificados. Permitido só com financiamento Banco Caixa.</summary>
    public bool ItbiBonus { get; private set; }
    public string? Notes { get; private set; }
    /// <summary>Simulação de pagamento do montador (nula nas propostas antigas, sem simulação).</summary>
    public ProposalSimulation? Simulation { get; private set; }
    /// <summary>Comparativo de cenários (até 3).</summary>
    public List<ProposalScenario> Scenarios { get; private set; } = [];
    public DateTimeOffset CreatedAt { get; private set; }
    public DateTimeOffset UpdatedAt { get; private set; }

    private Proposal() { }

    public Proposal(string id, ProposalData data, string status, DateTimeOffset createdAt) : base(id)
    {
        CreatedAt = createdAt;
        Update(data, createdAt);
        SetStatus(status, createdAt);
    }

    public ProposalData ToData() =>
        new(Table, LaunchId, DevelopmentName, Unit, Typology, ParkingSpaces, LeadId, ClientName, ClientPhone, BrokerId,
            ListPrice, SalePrice, ItbiBonus, Notes, Simulation, Scenarios);

    public void Update(ProposalData data, DateTimeOffset updatedAt)
    {
        Table = Guard.OneOf(data.Table, Catalogs.ProposalTables, nameof(Table));

        LaunchId = Trimmed(data.LaunchId);
        DevelopmentName = LaunchId is null
            ? Trimmed(data.DevelopmentName) ?? throw new DomainException("Informe o lançamento ou o nome do empreendimento.")
            : null;

        Unit = Guard.Required(data.Unit, nameof(Unit));
        Typology = Trimmed(data.Typology);
        ParkingSpaces = Trimmed(data.ParkingSpaces);

        LeadId = Trimmed(data.LeadId);
        ClientName = LeadId is null
            ? Trimmed(data.ClientName) ?? throw new DomainException("Informe o lead ou o nome do cliente.")
            : null;
        ClientPhone = LeadId is null ? Trimmed(data.ClientPhone) : null;

        BrokerId = Guard.Required(data.BrokerId, nameof(BrokerId));
        SalePrice = data.SalePrice > 0 ? data.SalePrice : throw new DomainException("O valor de venda deve ser maior que zero.");
        ListPrice = data.ListPrice is null || data.ListPrice >= SalePrice
            ? data.ListPrice
            : throw new DomainException("O valor de tabela não pode ser menor que o valor de venda.");
        ItbiBonus = !data.ItbiBonus || Table == CaixaTable
            ? data.ItbiBonus
            : throw new DomainException("O bônus de ITBI é permitido exclusivamente com financiamento Banco Caixa.");
        Notes = Trimmed(data.Notes);
        Simulation = data.Simulation?.Validated(Table);
        var scenarios = data.Scenarios ?? [];
        if (scenarios.Count > ProposalScenario.MaxScenarios)
            throw new DomainException($"A proposta aceita no máximo {ProposalScenario.MaxScenarios} cenários.");
        Scenarios = scenarios.Select(c => c.Validated()).ToList();
        UpdatedAt = updatedAt;
    }

    public void SetStatus(string status, DateTimeOffset updatedAt)
    {
        Status = Guard.OneOf(status, Catalogs.ProposalStatuses, nameof(Status));
        UpdatedAt = updatedAt;
    }

    private static string? Trimmed(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
