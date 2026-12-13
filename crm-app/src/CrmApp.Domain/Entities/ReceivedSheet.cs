using CrmApp.Domain.Common;

namespace CrmApp.Domain.Entities;

/// <summary>
/// Planilha que alguém compartilhou com a service account do sistema (Id = ID do arquivo no Google Drive), achada pela
/// verificação do Drive a cada ciclo. Fica guardada para o CRM não tratar a mesma planilha de novo:
/// <list type="bullet">
/// <item><c>ligada</c>: virou a planilha de uma equipe (sozinha, quando quem compartilhou é o gerente dela e a equipe
/// não tinha planilha, ou por escolha na tela);</item>
/// <item><c>pendente</c>: espera alguém escolher a equipe (e-mail que não é de gerente, ou equipe que já tem outra
/// planilha: <see cref="ManagerId"/> é a equipe sugerida);</item>
/// <item><c>descartada</c>: alguém disse que não é planilha de leads.</item>
/// </list>
/// </summary>
public sealed class ReceivedSheet : Entity
{
    public const string Pending = "pendente";
    public const string Linked = "ligada";
    public const string Discarded = "descartada";

    public string Title { get; private set; } = string.Empty;
    /// <summary>E-mail de quem compartilhou (ou do dono, quando o Google não informa quem compartilhou).</summary>
    public string? SharedByEmail { get; private set; }
    public string? SharedByName { get; private set; }
    public DateTimeOffset ReceivedAt { get; private set; }
    public string Status { get; private set; } = Pending;
    /// <summary>Equipe ligada (status ligada) ou sugerida (pendente com o e-mail de um gerente).</summary>
    public string? ManagerId { get; private set; }
    /// <summary>Por que ficou pendente, ou como foi ligada; mostrado na tela.</summary>
    public string? Note { get; private set; }
    /// <summary>Ligada sozinha pela verificação do Drive (sem ninguém escolher).</summary>
    public bool Automatic { get; private set; }
    public DateTimeOffset? ResolvedAt { get; private set; }

    private ReceivedSheet() { }

    public ReceivedSheet(string fileId, string title, string? sharedByEmail, string? sharedByName, DateTimeOffset receivedAt)
        : base(Guard.Required(fileId, "Id"))
    {
        Rename(title);
        SharedByEmail = string.IsNullOrWhiteSpace(sharedByEmail) ? null : sharedByEmail.Trim().ToLowerInvariant();
        SharedByName = string.IsNullOrWhiteSpace(sharedByName) ? null : sharedByName.Trim();
        ReceivedAt = receivedAt;
    }

    public bool IsPending => Status == Pending;

    public void Rename(string title) => Title = string.IsNullOrWhiteSpace(title) ? "(sem nome)" : title.Trim();

    /// <summary>Fica esperando a escolha da equipe (<paramref name="suggestedTeam"/> = equipe do gerente que compartilhou).</summary>
    public void Hold(string? suggestedTeam, string note)
    {
        Status = Pending;
        ManagerId = suggestedTeam;
        Note = note;
        Automatic = false;
        ResolvedAt = null;
    }

    /// <param name="managerId">Equipe que passa a ler a planilha; null = fica com o regional (leads sem equipe).</param>
    public void Link(string? managerId, bool automatic, string note, DateTimeOffset at)
    {
        Status = Linked;
        ManagerId = string.IsNullOrWhiteSpace(managerId) ? null : managerId;
        Automatic = automatic;
        Note = note;
        ResolvedAt = at;
    }

    /// <summary>A planilha foi removida no Armazenamento: não volta enquanto continuar compartilhada.</summary>
    public void MarkRemoved(DateTimeOffset at)
    {
        Status = Discarded;
        Note = "Removida no Armazenamento (com os leads importados dela).";
        Automatic = false;
        ResolvedAt = at;
    }

    public void Discard(DateTimeOffset at)
    {
        if (!IsPending) throw new DomainException("Só dá para descartar uma planilha que ainda espera a equipe.");
        Status = Discarded;
        Note = "Descartada: não é planilha de leads.";
        ResolvedAt = at;
    }
}
