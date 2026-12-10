using CrmApp.Domain.Common;
using CrmApp.Domain.ValueObjects;

namespace CrmApp.Domain.Entities;

/// <summary>Roleta do dia de uma equipe: ordem dos corretores para distribuição round-robin. Uma por data e equipe.</summary>
public sealed class RouletteDay : Entity
{
    public DateOnly Date { get; private set; }
    /// <summary>Equipe (id da conta do gerente) dona da roleta.</summary>
    public string? ManagerId { get; private set; }
    public List<BrokerSlot> Brokers { get; private set; } = [];
    public int NextIndex { get; private set; }
    public int DistributedCount { get; private set; }
    /// <summary>"Roleta Ativa": desligada, a distribuição fica pausada sem perder a ordem dos corretores.</summary>
    public bool IsActive { get; private set; } = true;
    public DateTimeOffset UpdatedAt { get; private set; }

    private RouletteDay() { }

    public RouletteDay(string id, DateOnly date, IEnumerable<string> brokerIds, int nextIndex,
        int distributedCount, DateTimeOffset updatedAt, bool isActive = true, string? managerId = null) : base(id)
    {
        Date = date;
        ManagerId = managerId;
        IsActive = isActive;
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

    public void SetActive(bool isActive) => IsActive = isActive;

    /// <summary>Roleta em funcionamento: ligada e com ao menos um corretor.</summary>
    public bool IsRunning => IsActive && Brokers.Count > 0;

    /// <summary>
    /// Próximo corretor da fila (rodízio contínuo): devolve o corretor da posição atual, avança a posição e soma um
    /// distribuído. Null quando a roleta não está em funcionamento.
    /// </summary>
    public string? TakeNext(DateTimeOffset now)
    {
        if (!IsRunning) return null;
        var brokerIds = BrokerIds;
        var brokerId = brokerIds[NextIndex % brokerIds.Count];
        NextIndex = (NextIndex + 1) % brokerIds.Count;
        DistributedCount++;
        UpdatedAt = now;
        return brokerId;
    }

    /// <summary>
    /// Próximo corretor da vez que esteja livre (<paramref name="isAvailable"/>): os ocupados são pulados e a vez segue
    /// adiante. Null se ninguém estiver livre; nesse caso a vez não muda.
    /// </summary>
    public string? TakeNextAvailable(DateTimeOffset now, Func<string, bool> isAvailable)
    {
        if (!IsRunning) return null;
        var brokerIds = BrokerIds;
        for (var step = 0; step < brokerIds.Count; step++)
        {
            var index = (NextIndex + step) % brokerIds.Count;
            if (!isAvailable(brokerIds[index])) continue;
            NextIndex = (index + 1) % brokerIds.Count;
            DistributedCount++;
            UpdatedAt = now;
            return brokerIds[index];
        }
        return null;
    }
}
