using CrmApp.Domain.Common;
using CrmApp.Domain.ValueObjects;

namespace CrmApp.Domain.Entities;

/// <summary>Consolidado diário da equipe (dashboard). Id = data (yyyy-MM-dd).</summary>
public sealed class DashboardDailyMetric : Entity
{
    public DateOnly Date { get; private set; }
    public int LeadsReceived { get; private set; }
    public int HotLeads { get; private set; }
    public List<StagePassage> StagePassages { get; private set; } = [];
    public List<OriginLeadCount> OriginLeads { get; private set; } = [];

    private DashboardDailyMetric() { }

    public DashboardDailyMetric(string id, DateOnly date, int leadsReceived, int hotLeads,
        IEnumerable<StagePassage> stagePassages, IEnumerable<OriginLeadCount> originLeads) : base(id)
    {
        Date = date;
        LeadsReceived = Guard.NotNegative(leadsReceived, nameof(LeadsReceived));
        HotLeads = Guard.NotNegative(hotLeads, nameof(HotLeads));
        StagePassages = stagePassages.ToList();
        OriginLeads = originLeads.ToList();
    }
}

/// <summary>Consolidado diário por corretor. Id = "{data}_{brokerId}".</summary>
public sealed class BrokerDailyMetric : Entity
{
    public DateOnly Date { get; private set; }
    public string BrokerId { get; private set; } = string.Empty;
    public int LeadsReceived { get; private set; }
    public List<StagePassage> StagePassages { get; private set; } = [];

    private BrokerDailyMetric() { }

    public BrokerDailyMetric(string id, DateOnly date, string brokerId, int leadsReceived,
        IEnumerable<StagePassage> stagePassages) : base(id)
    {
        Date = date;
        BrokerId = Guard.Required(brokerId, nameof(BrokerId));
        LeadsReceived = Guard.NotNegative(leadsReceived, nameof(LeadsReceived));
        StagePassages = stagePassages.ToList();
    }
}

/// <summary>Indicadores atuais por corretor. Id = brokerId.</summary>
public sealed class BrokerStats : Entity
{
    public int ActiveLeads { get; private set; }
    public int HotLeads { get; private set; }
    public int Closings { get; private set; }

    private BrokerStats() { }

    public BrokerStats(string brokerId, int activeLeads, int hotLeads, int closings) : base(brokerId)
    {
        ActiveLeads = Guard.NotNegative(activeLeads, nameof(ActiveLeads));
        HotLeads = Guard.NotNegative(hotLeads, nameof(HotLeads));
        Closings = Guard.NotNegative(closings, nameof(Closings));
    }
}

/// <summary>Venda concluída.</summary>
public sealed class Sale : Entity
{
    public string BrokerId { get; private set; } = string.Empty;
    public string LeadName { get; private set; } = string.Empty;
    public decimal Value { get; private set; }
    public DateTimeOffset ClosedAt { get; private set; }

    private Sale() { }

    public Sale(string id, string brokerId, string leadName, decimal value, DateTimeOffset closedAt) : base(id)
    {
        BrokerId = Guard.Required(brokerId, nameof(BrokerId));
        LeadName = Guard.Required(leadName, nameof(LeadName));
        if (value < 0) throw new DomainException("O valor da venda não pode ser negativo.");
        Value = value;
        ClosedAt = closedAt;
    }
}

/// <summary>Escala de plantão do dia. Id = data.</summary>
public sealed class DutyShift : Entity
{
    public DateOnly Date { get; private set; }
    public List<BrokerSlot> Brokers { get; private set; } = [];

    private DutyShift() { }

    public DutyShift(string id, DateOnly date, IEnumerable<string> brokerIds) : base(id)
    {
        Date = date;
        Brokers = BrokerSlot.FromList(brokerIds);
    }

    public IReadOnlyList<string> BrokerIds => Brokers.OrderBy(b => b.Position).Select(b => b.BrokerId).ToList();
}
