using CrmApp.Domain.Common;
using CrmApp.Domain.ValueObjects;

namespace CrmApp.Domain.Entities;

/// <summary>Roleta do dia: ordem dos corretores para distribuição round-robin de leads. Uma por data.</summary>
public sealed class RouletteDay : Entity
{
    public DateOnly Date { get; private set; }
    public List<BrokerSlot> Brokers { get; private set; } = [];
    public int NextIndex { get; private set; }
    public int DistributedCount { get; private set; }
    public DateTimeOffset UpdatedAt { get; private set; }

    private RouletteDay() { }

    public RouletteDay(string id, DateOnly date, IEnumerable<string> brokerIds, int nextIndex,
        int distributedCount, DateTimeOffset updatedAt) : base(id)
    {
        Date = date;
        Update(brokerIds, nextIndex, distributedCount, updatedAt);
    }

    public IReadOnlyList<string> BrokerIds => Brokers.OrderBy(b => b.Position).Select(b => b.BrokerId).ToList();

    public void Update(IEnumerable<string> brokerIds, int nextIndex, int distributedCount, DateTimeOffset updatedAt)
    {
        Brokers = BrokerSlot.FromList(brokerIds);
        NextIndex = Brokers.Count == 0 ? 0 : Guard.NotNegative(nextIndex, nameof(NextIndex)) % Brokers.Count;
        DistributedCount = Guard.NotNegative(distributedCount, nameof(DistributedCount));
        UpdatedAt = updatedAt;
    }
}
