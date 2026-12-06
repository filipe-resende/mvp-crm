namespace CrmApp.Domain.ValueObjects;

/// <summary>Quantidade de passagens por uma etapa do funil (linha de tabela filha).</summary>
public sealed class StagePassage
{
    public string StageId { get; private set; } = string.Empty;
    public int Count { get; private set; }

    private StagePassage() { }
    public StagePassage(string stageId, int count) { StageId = stageId; Count = count; }
}

/// <summary>Quantidade de leads recebidos por origem (linha de tabela filha).</summary>
public sealed class OriginLeadCount
{
    public string OriginId { get; private set; } = string.Empty;
    public int Count { get; private set; }

    private OriginLeadCount() { }
    public OriginLeadCount(string originId, int count) { OriginId = originId; Count = count; }
}

/// <summary>Corretor escalado em uma lista ordenada (plantão, roleta).</summary>
public sealed class BrokerSlot
{
    public string BrokerId { get; private set; } = string.Empty;
    public int Position { get; private set; }

    private BrokerSlot() { }
    public BrokerSlot(string brokerId, int position) { BrokerId = brokerId; Position = position; }

    public static List<BrokerSlot> FromList(IEnumerable<string> brokerIds) =>
        brokerIds.Distinct().Select((id, index) => new BrokerSlot(id, index)).ToList();
}
