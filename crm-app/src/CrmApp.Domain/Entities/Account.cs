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

    /// <summary>Gerente (conta) da equipe do corretor. Só corretores têm; a equipe de um gerente é ele mesmo.</summary>
    public string? ManagerId { get; private set; }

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
        if (Role != Catalogs.BrokerRole) ManagerId = null;
    }

    /// <summary>Equipe do corretor; ignorado (fica null) para os demais cargos.</summary>
    public void AssignManager(string? managerId) =>
        ManagerId = Role == Catalogs.BrokerRole && !string.IsNullOrWhiteSpace(managerId) ? managerId : null;

    /// <summary>Liga a conta da Equipe ao usuário de login.</summary>
    public void LinkUser(string userId) => UserId = Guard.Required(userId, nameof(UserId));

    /// <summary>Equipe (id do gerente) a que a conta pertence: o próprio gerente ou o gerente do corretor.</summary>
    public string? TeamId => Role == Catalogs.ManagerRole ? Id : Role == Catalogs.BrokerRole ? ManagerId : null;

    public bool SeesAllTeams => Catalogs.AllTeamsRoles.Contains(Role);
}
