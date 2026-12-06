namespace CrmApp.Domain.Common;

/// <summary>
/// Entidade base. As chaves são texto para manter compatibilidade com os ids do db.json
/// (slugs como "meta-ads" ou datas como "2026-11-01").
/// </summary>
public abstract class Entity
{
    public string Id { get; protected set; } = string.Empty;

    protected Entity() { }

    protected Entity(string id)
    {
        if (string.IsNullOrWhiteSpace(id)) throw new DomainException("O id da entidade é obrigatório.");
        Id = id;
    }

    public static string NewId() => Guid.NewGuid().ToString("N")[..12];
}
