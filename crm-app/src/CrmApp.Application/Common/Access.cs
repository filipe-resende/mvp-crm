using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Abstractions.Services;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Common;

/// <summary>
/// O que o usuário logado enxerga, a partir da conta da Equipe ligada ao login:
/// <list type="bullet">
/// <item>gerente regional, diretor e superadmin: todas as equipes (podem escolher uma com <c>managerId</c>);</item>
/// <item>gerente: a própria equipe (<c>TeamId</c> = id da conta dele);</item>
/// <item>corretor: os leads encaminhados a ele, dentro da equipe do gerente dele.</item>
/// </list>
/// </summary>
public sealed record AccessContext(string AccountId, string Role, string? TeamId, string? BrokerId)
{
    public bool SeesAllTeams => Catalogs.AllTeamsRoles.Contains(Role);
    public bool IsBroker => Role == Catalogs.BrokerRole;

    /// <summary>
    /// Equipe em que a operação acontece. Quem vê tudo usa a pedida (pode ser null = todas); os demais ficam na
    /// própria equipe e recebem 403 ao pedir outra.
    /// </summary>
    public string? ResolveTeam(string? requestedManagerId)
    {
        if (SeesAllTeams) return string.IsNullOrWhiteSpace(requestedManagerId) ? null : requestedManagerId;
        if (!string.IsNullOrWhiteSpace(requestedManagerId) && requestedManagerId != TeamId)
            throw new ForbiddenException("Você só tem acesso à sua equipe.");
        return TeamId;
    }

    /// <summary>Como <see cref="ResolveTeam"/>, mas a operação exige uma equipe (roleta, planilha).</summary>
    public string RequireTeam(string? requestedManagerId) =>
        ResolveTeam(requestedManagerId) ?? throw new DomainException(SeesAllTeams
            ? "Escolha a equipe (managerId) para esta operação."
            : "Sua conta não está em uma equipe: peça ao gerente para incluí-la.");

    /// <summary>403 quando o registro é de outra equipe.</summary>
    public void EnsureTeam(string? managerId)
    {
        if (!SeesAllTeams && managerId != TeamId) throw new ForbiddenException("Este registro é de outra equipe.");
    }

    /// <summary>Exige cargo de gestão (gerente ou acima).</summary>
    public void EnsureManagement()
    {
        if (IsBroker) throw new ForbiddenException("Operação exclusiva da gerência.");
    }

    public void EnsureAllTeams()
    {
        if (!SeesAllTeams) throw new ForbiddenException("Operação exclusiva de gerente regional, diretor ou superadmin.");
    }
}

/// <summary>Acesso do usuário da requisição (resolvido uma vez por requisição).</summary>
public interface ICurrentAccess
{
    Task<AccessContext> GetAsync(CancellationToken cancellationToken);
}

internal sealed class CurrentAccess(ICurrentUser currentUser, IReadDbContext db) : ICurrentAccess
{
    private AccessContext? _access;

    public async Task<AccessContext> GetAsync(CancellationToken cancellationToken)
    {
        if (_access is not null) return _access;
        var userId = currentUser.Id ?? throw new UnauthorizedException("Usuário não autenticado.");
        var account = await db.Query<Account>().FirstOrDefaultAsync(a => a.UserId == userId, cancellationToken)
                      ?? throw new ForbiddenException("Seu login não está ligado a uma conta da Equipe.");
        if (account.Status != "ativo") throw new ForbiddenException("Sua conta não está ativa.");
        return _access = AccessFor(account);
    }

    public static AccessContext AccessFor(Account account) =>
        new(account.Id, account.Role, account.TeamId, account.BrokerId);
}

public static class AccessQueryExtensions
{
    /// <summary>Corretores da equipe (os da conta do gerente e o próprio gerente, se tiver cadastro de corretor).</summary>
    public static IQueryable<string> TeamBrokerIds(this IReadDbContext db, string? teamId) =>
        db.Query<Account>()
            .Where(a => a.BrokerId != null && teamId != null && (a.ManagerId == teamId || a.Id == teamId))
            .Select(a => a.BrokerId!);

    /// <summary>Leads visíveis: todos, os da equipe ou os do corretor.</summary>
    public static IQueryable<Lead> VisibleTo(this IQueryable<Lead> leads, AccessContext access) =>
        access.SeesAllTeams ? leads
        // Corretor: os leads dele e os que ele encaminhou (estes só para consulta; editar exige ser o corretor do lead).
        : access.IsBroker ? leads.Where(l => (l.BrokerId != null && l.BrokerId == access.BrokerId) ||
                                             (l.ForwardedByBrokerId != null && l.ForwardedByBrokerId == access.BrokerId))
        : leads.Where(l => l.ManagerId == access.TeamId);
}
