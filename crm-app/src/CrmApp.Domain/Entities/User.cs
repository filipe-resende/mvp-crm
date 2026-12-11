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

    /// <summary>
    /// Muda a cada troca de senha e vai no token (claim <c>sstamp</c>): token emitido antes da troca deixa de valer.
    /// </summary>
    public string SecurityStamp { get; private set; } = string.Empty;

    /// <summary>
    /// Senha definida por outra pessoa (padrão de cadastro, gerência ou carga de teste): o usuário precisa trocá-la
    /// antes de usar o sistema.
    /// </summary>
    public bool MustChangePassword { get; private set; }

    private User() { }

    public User(string id, string name, string email, string passwordHash, string role,
        string? phone, string? creci, bool whatsappConnected) : base(id)
    {
        UpdateProfile(name, email, phone, creci);
        PasswordHash = Guard.Required(passwordHash, nameof(PasswordHash));
        Role = Guard.Required(role, nameof(Role));
        WhatsappConnected = whatsappConnected;
        SecurityStamp = NewStamp();
    }

    public void UpdateProfile(string name, string email, string? phone, string? creci)
    {
        Name = Guard.Required(name, nameof(Name));
        Email = Guard.Required(email, nameof(Email)).ToLowerInvariant();
        Phone = phone?.Trim();
        Creci = creci?.Trim();
    }

    /// <summary>Troca feita pelo próprio usuário: libera o acesso e invalida os tokens anteriores.</summary>
    public void ChangePassword(string passwordHash)
    {
        PasswordHash = Guard.Required(passwordHash, nameof(PasswordHash));
        MustChangePassword = false;
        SecurityStamp = NewStamp();
    }

    /// <summary>Exige a troca da senha no próximo acesso (senha definida por outra pessoa).</summary>
    public void RequirePasswordChange() => MustChangePassword = true;

    private static string NewStamp() => Guid.NewGuid().ToString("N");

    public void SetWhatsappConnected(bool connected) => WhatsappConnected = connected;
}
