using CrmApp.Domain.Common;

namespace CrmApp.Domain.Entities;

/// <summary>Etapa do pipeline (kanban). <see cref="Total"/> é o contador exibido na coluna.</summary>
public sealed class Stage : Entity
{
    public int Order { get; private set; }
    public string Name { get; private set; } = string.Empty;
    public int Total { get; private set; }
    public string Tone { get; private set; } = string.Empty;
    public bool AllowsBulkForward { get; private set; }

    private Stage() { }

    public Stage(string id, int order, string name, int total, string tone, bool allowsBulkForward) : base(id)
    {
        Order = order;
        Name = Guard.Required(name, nameof(Name));
        Total = Guard.NotNegative(total, nameof(Total));
        Tone = Guard.Required(tone, nameof(Tone));
        AllowsBulkForward = allowsBulkForward;
    }

    public void SetTotal(int total) => Total = Math.Max(0, total);
    public void Increment() => Total++;
    public void Add(int count) => Total = Math.Max(0, Total + count);
    public void Decrement() => Total = Math.Max(0, Total - 1);
}

public sealed class Broker : Entity
{
    public string Name { get; private set; } = string.Empty;
    public string ShortName { get; private set; } = string.Empty;

    private Broker() { }

    public Broker(string id, string name, string shortName) : base(id)
    {
        Name = Guard.Required(name, nameof(Name));
        ShortName = Guard.Required(shortName, nameof(ShortName));
    }
}

/// <summary>Origem oficial de leads (Meta ADS, Site...).</summary>
public sealed class Origin : Entity
{
    public string Name { get; private set; } = string.Empty;
    public int LeadCount { get; private set; }

    private Origin() { }

    public Origin(string id, string name, int leadCount) : base(id)
    {
        Rename(name);
        SetLeadCount(leadCount);
    }

    public void Rename(string name) => Name = Guard.Required(name, nameof(Name));
    public void SetLeadCount(int leadCount) => LeadCount = Math.Max(0, leadCount);
    public void AddLeads(int count) => LeadCount = Math.Max(0, LeadCount + count);
}

/// <summary>Página/landing de captação do lead.</summary>
public sealed class SourcePage : Entity
{
    public string Name { get; private set; } = string.Empty;

    private SourcePage() { }
    public SourcePage(string id, string name) : base(id) => Name = Guard.Required(name, nameof(Name));
}

public sealed class IncomeRange : Entity
{
    public string Label { get; private set; } = string.Empty;
    public string ShortLabel { get; private set; } = string.Empty;
    public string Tone { get; private set; } = string.Empty;
    public int LeadCount { get; private set; }

    private IncomeRange() { }

    public IncomeRange(string id, string label, string shortLabel, string tone, int leadCount) : base(id)
    {
        Label = Guard.Required(label, nameof(Label));
        ShortLabel = Guard.Required(shortLabel, nameof(ShortLabel));
        Tone = Guard.OneOf(tone, Catalogs.IncomeTones, nameof(Tone));
        LeadCount = Guard.NotNegative(leadCount, nameof(LeadCount));
    }
}

/// <summary>Tipologia do imóvel de interesse (Studio, 2 quartos...).</summary>
public sealed class Typology : Entity
{
    public string Name { get; private set; } = string.Empty;

    private Typology() { }
    public Typology(string id, string name) : base(id) => Name = Guard.Required(name, nameof(Name));
}

/// <summary>Variante legada de origem que pode ser unificada a uma origem oficial.</summary>
public sealed class OriginVariant : Entity
{
    public string Name { get; private set; } = string.Empty;
    public int LeadCount { get; private set; }
    public string SuggestedOriginId { get; private set; } = string.Empty;

    private OriginVariant() { }

    public OriginVariant(string id, string name, int leadCount, string suggestedOriginId) : base(id)
    {
        Name = Guard.Required(name, nameof(Name));
        LeadCount = Guard.NotNegative(leadCount, nameof(LeadCount));
        SuggestedOriginId = Guard.Required(suggestedOriginId, nameof(SuggestedOriginId));
    }
}
