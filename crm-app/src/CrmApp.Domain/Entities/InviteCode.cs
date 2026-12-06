using CrmApp.Domain.Common;

namespace CrmApp.Domain.Entities;

/// <summary>Código de convite para cadastro de novos membros.</summary>
public sealed class InviteCode : Entity
{
    public string Code { get; private set; } = string.Empty;
    public int Uses { get; private set; }
    public int MaxUses { get; private set; }
    public bool IsDefault { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }
    public DateTimeOffset? RevokedAt { get; private set; }

    private InviteCode() { }

    public InviteCode(string id, string code, int uses, int maxUses, bool isDefault,
        DateTimeOffset createdAt, DateTimeOffset? revokedAt) : base(id)
    {
        Code = Guard.Required(code, nameof(Code)).ToUpperInvariant();
        MaxUses = maxUses > 0 ? maxUses : throw new DomainException("O limite de usos deve ser maior que zero.");
        Uses = Guard.NotNegative(uses, nameof(Uses));
        IsDefault = isDefault;
        CreatedAt = createdAt;
        RevokedAt = revokedAt;
    }

    public bool IsAvailable => RevokedAt is null && Uses < MaxUses;

    public void Update(int uses, int maxUses, bool isDefault, DateTimeOffset? revokedAt)
    {
        if (maxUses <= 0) throw new DomainException("O limite de usos deve ser maior que zero.");
        Uses = Guard.NotNegative(uses, nameof(Uses));
        MaxUses = maxUses;
        IsDefault = isDefault;
        RevokedAt = revokedAt;
    }
}
