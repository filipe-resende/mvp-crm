using CrmApp.Domain.Common;

namespace CrmApp.Domain.Entities;

/// <summary>Usuário que acessa o CRM (gestor/diretor). A senha é guardada apenas como hash.</summary>
public sealed class User : Entity
{
    public string Name { get; private set; } = string.Empty;
    public string Email { get; private set; } = string.Empty;
    public string PasswordHash { get; private set; } = string.Empty;
    public string Role { get; private set; } = string.Empty;
    public string? Phone { get; private set; }
    public string? Creci { get; private set; }
    public bool WhatsappConnected { get; private set; }

    private User() { }

    public User(string id, string name, string email, string passwordHash, string role,
        string? phone, string? creci, bool whatsappConnected) : base(id)
    {
        UpdateProfile(name, email, phone, creci);
        PasswordHash = Guard.Required(passwordHash, nameof(PasswordHash));
        Role = Guard.Required(role, nameof(Role));
        WhatsappConnected = whatsappConnected;
    }

    public void UpdateProfile(string name, string email, string? phone, string? creci)
    {
        Name = Guard.Required(name, nameof(Name));
        Email = Guard.Required(email, nameof(Email)).ToLowerInvariant();
        Phone = phone?.Trim();
        Creci = creci?.Trim();
    }

    public void ChangePasswordHash(string passwordHash) => PasswordHash = Guard.Required(passwordHash, nameof(PasswordHash));

    public void SetWhatsappConnected(bool connected) => WhatsappConnected = connected;
}
