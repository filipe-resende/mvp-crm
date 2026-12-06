using CrmApp.Domain.Common;

namespace CrmApp.Domain.Entities;

/// <summary>Conta de membro da equipe (corretores, gerentes...).</summary>
public sealed class Account : Entity
{
    public string Name { get; private set; } = string.Empty;
    public string? Email { get; private set; }
    public string Role { get; private set; } = string.Empty;
    public string Status { get; private set; } = string.Empty;
    public string? Phone { get; private set; }
    public string? Creci { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }
    public string? BrokerId { get; private set; }
    public string? UserId { get; private set; }
    public DateTimeOffset? PasswordResetRequestedAt { get; private set; }

    private Account() { }

    public Account(string id, string name, string? email, string role, string status, string? phone, string? creci,
        DateTimeOffset createdAt, string? brokerId, string? userId, DateTimeOffset? passwordResetRequestedAt) : base(id)
    {
        CreatedAt = createdAt;
        UserId = userId;
        Update(name, email, role, status, phone, creci, brokerId, passwordResetRequestedAt);
    }

    public void Update(string name, string? email, string role, string status, string? phone, string? creci,
        string? brokerId, DateTimeOffset? passwordResetRequestedAt)
    {
        Name = Guard.Required(name, nameof(Name));
        Email = string.IsNullOrWhiteSpace(email) ? null : email.Trim().ToLowerInvariant();
        Role = Guard.OneOf(role, Catalogs.AccountRoles, nameof(Role));
        Status = Guard.OneOf(status, Catalogs.AccountStatuses, nameof(Status));
        Phone = phone;
        Creci = creci;
        BrokerId = brokerId;
        PasswordResetRequestedAt = passwordResetRequestedAt;
    }
}
