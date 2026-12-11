using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Abstractions.Services;
using CrmApp.Application.Common;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.Accounts;

/// <summary>Membro da Equipe. <c>ManagerId</c> = gerente do corretor (equipe).</summary>
public sealed record AccountDto(string Id, string Name, string? Email, string Role, string Status, string? Phone,
    string? Creci, DateTimeOffset CreatedAt, string? BrokerId, string? UserId, DateTimeOffset? PasswordResetRequestedAt,
    string? ManagerId);

internal static class AccountMapping
{
    public static AccountDto ToDto(this Account a) => new(a.Id, a.Name, a.Email, a.Role, a.Status, a.Phone, a.Creci,
        a.CreatedAt, a.BrokerId, a.UserId, a.PasswordResetRequestedAt, a.ManagerId);
}

// ---------- Consultas ----------

/// <summary>
/// Contas visíveis: quem vê todas as equipes recebe todas; o gerente, ele e os corretores dele; o corretor, só a dele.
/// <c>ManagerId</c> filtra uma equipe (o gerente e os corretores dele).
/// </summary>
public sealed record GetAccountsQuery(string? Status, string? Role, string? ManagerId = null) : IQuery<IReadOnlyList<AccountDto>>;

public sealed record GetAccountByIdQuery(string Id) : IQuery<AccountDto>;

internal sealed class AccountQueryHandlers(IReadDbContext db, ICurrentAccess currentAccess) :
    IQueryHandler<GetAccountsQuery, IReadOnlyList<AccountDto>>,
    IQueryHandler<GetAccountByIdQuery, AccountDto>
{
    public async Task<IReadOnlyList<AccountDto>> Handle(GetAccountsQuery q, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var accounts = db.Query<Account>();
        if (access.IsBroker) accounts = accounts.Where(a => a.Id == access.AccountId);
        else if (access.ResolveTeam(q.ManagerId) is { } team) accounts = accounts.Where(a => a.Id == team || a.ManagerId == team);
        if (q.Status is not null) accounts = accounts.Where(a => a.Status == q.Status);
        if (q.Role is not null) accounts = accounts.Where(a => a.Role == q.Role);
        return (await accounts.OrderBy(a => a.Name).ToListAsync(cancellationToken)).Select(a => a.ToDto()).ToList();
    }

    public async Task<AccountDto> Handle(GetAccountByIdQuery q, CancellationToken cancellationToken)
    {
        var account = await db.Query<Account>().FirstOrDefaultAsync(a => a.Id == q.Id, cancellationToken)
                      ?? throw new NotFoundException(nameof(Account), q.Id);
        AccountRules.EnsureCanSee(await currentAccess.GetAsync(cancellationToken), account);
        return account.ToDto();
    }
}

// ---------- Criar ----------

/// <summary>
/// Cadastro manual de membro (já pode vir ativo). Conta ativa com e-mail ganha login com <c>Password</c> (padrão
/// <see cref="AccountRules.DefaultPassword"/>). Corretor e gerente sem <c>BrokerId</c> ganham o cadastro de corretor
/// (para entrar na roleta). O gerente só cadastra corretores, sempre na própria equipe.
/// </summary>
public sealed record CreateAccountCommand(string Name, string? Email, string Role, string? Status, string? Phone,
    string? Creci, string? BrokerId, DateTimeOffset? CreatedAt, string? ManagerId = null, string? Password = null)
    : ICommand<AccountDto>;

internal sealed class CreateAccountCommandValidator : AbstractValidator<CreateAccountCommand>
{
    public CreateAccountCommandValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(200);
        RuleFor(x => x.Email).EmailAddress().When(x => !string.IsNullOrWhiteSpace(x.Email));
        RuleFor(x => x.Role).In(Catalogs.AccountRoles);
        RuleFor(x => x.Status).InOrNull(Catalogs.AccountStatuses);
        RuleFor(x => x.Password).MinimumLength(8).MaximumLength(128).When(x => !string.IsNullOrEmpty(x.Password));
    }
}

internal sealed class CreateAccountCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock, ICurrentAccess currentAccess,
    IPasswordHasher hasher) : ICommandHandler<CreateAccountCommand, AccountDto>
{
    public async Task<AccountDto> Handle(CreateAccountCommand c, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        AccountRules.EnsureCanAssignRole(access, c.Role);
        await AccountRules.EnsureUniqueEmailAsync(unitOfWork, c.Email, null, cancellationToken);
        await unitOfWork.EnsureReferenceAsync<Broker>(c.BrokerId, "brokerId", cancellationToken);
        var managerId = access.SeesAllTeams ? c.ManagerId : access.TeamId;
        if (c.Role == Catalogs.BrokerRole) await Leads.LeadReferences.EnsureTeamAsync(unitOfWork, managerId, cancellationToken);

        var account = new Account(Entity.NewId(), c.Name, c.Email, c.Role, c.Status ?? "ativo", c.Phone, c.Creci,
            c.CreatedAt ?? clock.GetLocalNow(), c.BrokerId, null, null);
        account.AssignManager(managerId);
        AccountRules.EnsureBroker(unitOfWork, account);
        await AccountRules.EnsureLoginAsync(unitOfWork, hasher, account, c.Password, cancellationToken);
        unitOfWork.Repository<Account>().Add(account);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return account.ToDto();
    }
}

// ---------- Atualizar (PATCH): aprovar/reprovar, suspender, pedir redefinição de senha ----------

public sealed record UpdateAccountCommand : ICommand<AccountDto>
{
    public string Id { get; init; } = string.Empty;
    public Optional<string> Name { get; init; }
    public Optional<string?> Email { get; init; }
    public Optional<string> Role { get; init; }
    public Optional<string> Status { get; init; }
    public Optional<string?> Phone { get; init; }
    public Optional<string?> Creci { get; init; }
    public Optional<string?> BrokerId { get; init; }
    public Optional<DateTimeOffset?> PasswordResetRequestedAt { get; init; }
    /// <summary>Equipe do corretor (id da conta do gerente): só quem vê todas as equipes troca.</summary>
    public Optional<string?> ManagerId { get; init; }
}

internal sealed class UpdateAccountCommandValidator : AbstractValidator<UpdateAccountCommand>
{
    public UpdateAccountCommandValidator()
    {
        this.WhenSent(x => x.Name, r => r.NotEmpty().MaximumLength(200));
        this.WhenSent(x => x.Role, r => r.In(Catalogs.AccountRoles));
        this.WhenSent(x => x.Status, r => r.In(Catalogs.AccountStatuses));
    }
}

internal sealed class UpdateAccountCommandHandler(IUnitOfWork unitOfWork, ICurrentAccess currentAccess, IPasswordHasher hasher)
    : ICommandHandler<UpdateAccountCommand, AccountDto>
{
    public async Task<AccountDto> Handle(UpdateAccountCommand c, CancellationToken cancellationToken)
    {
        var a = await unitOfWork.GetRequiredAsync<Account>(c.Id, cancellationToken);
        var access = await currentAccess.GetAsync(cancellationToken);
        AccountRules.EnsureCanManage(access, a);
        if (c.Role.HasValue && c.Role.Value != a.Role) AccountRules.EnsureCanAssignRole(access, c.Role.Value);
        if (c.Email.HasValue) await AccountRules.EnsureUniqueEmailAsync(unitOfWork, c.Email.Value, a.Id, cancellationToken);
        if (c.BrokerId.HasValue) await unitOfWork.EnsureReferenceAsync<Broker>(c.BrokerId.Value, "brokerId", cancellationToken);

        a.Update(c.Name.Or(a.Name), c.Email.Or(a.Email), c.Role.Or(a.Role), c.Status.Or(a.Status), c.Phone.Or(a.Phone),
            c.Creci.Or(a.Creci), c.BrokerId.Or(a.BrokerId), c.PasswordResetRequestedAt.Or(a.PasswordResetRequestedAt));
        if (c.ManagerId.HasValue && c.ManagerId.Value != a.ManagerId)
        {
            access.EnsureAllTeams();
            await Leads.LeadReferences.EnsureTeamAsync(unitOfWork, c.ManagerId.Value, cancellationToken);
            a.AssignManager(c.ManagerId.Value);
        }
        AccountRules.EnsureBroker(unitOfWork, a);
        await AccountRules.EnsureLoginAsync(unitOfWork, hasher, a, null, cancellationToken);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return a.ToDto();
    }
}

// ---------- Excluir ----------

public sealed record DeleteAccountCommand(string Id) : ICommand;

internal sealed class DeleteAccountCommandHandler(IUnitOfWork unitOfWork, ICurrentAccess currentAccess)
    : ICommandHandler<DeleteAccountCommand, Unit>
{
    public async Task<Unit> Handle(DeleteAccountCommand c, CancellationToken cancellationToken)
    {
        var account = await unitOfWork.GetRequiredAsync<Account>(c.Id, cancellationToken);
        AccountRules.EnsureCanManage(await currentAccess.GetAsync(cancellationToken), account);
        var hasTeam = await unitOfWork.Repository<Account>().AnyAsync(a => a.ManagerId == account.Id, cancellationToken) ||
                      await unitOfWork.Repository<Lead>().AnyAsync(l => l.ManagerId == account.Id, cancellationToken) ||
                      await unitOfWork.Repository<RouletteDay>().AnyAsync(r => r.ManagerId == account.Id, cancellationToken);
        if (hasTeam)
            throw new ConflictException("Este gerente ainda tem corretores, leads ou roletas: transfira a equipe antes de excluir.");
        unitOfWork.Repository<Account>().Remove(account);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}

internal static class AccountRules
{
    /// <summary>Senha inicial de quem é cadastrado sem senha (a mesma que o crm-web mostra ao cadastrar).</summary>
    public const string DefaultPassword = "Skip@Pass";

    private static readonly Dictionary<string, string> RoleLabels = new()
    {
        ["corretor"] = "Corretor", ["gerente"] = "Gerente", ["gerente-regional"] = "Gerente Regional",
        ["diretor"] = "Diretor", ["superadmin"] = "Superadmin",
    };

    public static string RoleLabel(string role) => RoleLabels.GetValueOrDefault(role, role);

    /// <summary>
    /// Quem cadastra (ou promove para) cada cargo: corretor, gerente para cima; gerente, gerente regional para cima;
    /// gerente regional, diretor e superadmin, só diretor e superadmin. Corretor não cadastra ninguém.
    /// </summary>
    public static void EnsureCanAssignRole(AccessContext access, string role)
    {
        if (access.IsBroker) throw new ForbiddenException("Corretores não cadastram membros.");
        var allowed = role switch
        {
            Catalogs.BrokerRole => true,
            Catalogs.ManagerRole => access.SeesAllTeams,
            _ => access.Role is "diretor" or "superadmin",
        };
        if (!allowed) throw new ForbiddenException($"Seu cargo não pode cadastrar {RoleLabel(role)}.");
    }

    public static void EnsureCanSee(AccessContext access, Account account)
    {
        var visible = access.SeesAllTeams ||
                      account.Id == access.AccountId ||
                      (!access.IsBroker && account.ManagerId == access.TeamId);
        if (!visible) throw new NotFoundException(nameof(Account), account.Id);
    }

    /// <summary>Gerente altera só os corretores dele; quem vê todas as equipes altera qualquer conta.</summary>
    public static void EnsureCanManage(AccessContext access, Account account)
    {
        EnsureCanSee(access, account);
        access.EnsureManagement();
        if (!access.SeesAllTeams && account.ManagerId != access.TeamId)
            throw new ForbiddenException("Você só altera os corretores da sua equipe.");
    }

    /// <summary>Corretor e gerente precisam de um cadastro de corretor para entrar na Roleta do Dia.</summary>
    public static void EnsureBroker(IUnitOfWork uow, Account account)
    {
        if (account.BrokerId is not null || account.Role is not (Catalogs.BrokerRole or Catalogs.ManagerRole)) return;
        var parts = account.Name.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        var shortName = parts.Length > 1 ? $"{parts[0]} {parts[^1]}" : account.Name;
        var broker = new Broker(Entity.NewId(), account.Name, shortName);
        uow.Repository<Broker>().Add(broker);
        account.Update(account.Name, account.Email, account.Role, account.Status, account.Phone, account.Creci, broker.Id,
            account.PasswordResetRequestedAt);
    }

    /// <summary>Conta ativa com e-mail e sem login ganha um usuário (senha informada ou a padrão).</summary>
    public static async Task EnsureLoginAsync(IUnitOfWork uow, IPasswordHasher hasher, Account account, string? password,
        CancellationToken ct)
    {
        if (account.UserId is not null || account.Status != "ativo" || account.Email is null) return;
        if (await uow.Repository<User>().AnyAsync(u => u.Email == account.Email, ct))
            throw new ConflictException($"Já existe um login com o e-mail '{account.Email}'.");
        var user = new User(Entity.NewId(), account.Name, account.Email,
            hasher.Hash(string.IsNullOrEmpty(password) ? DefaultPassword : password), RoleLabel(account.Role),
            account.Phone, account.Creci, false);
        // Senha escolhida por quem cadastrou (ou a padrão): o membro troca no primeiro acesso.
        user.RequirePasswordChange();
        uow.Repository<User>().Add(user);
        account.LinkUser(user.Id);
    }

    public static async Task EnsureUniqueEmailAsync(IUnitOfWork uow, string? email, string? currentId, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(email)) return;
        var normalized = email.Trim().ToLowerInvariant();
        if (await uow.Repository<Account>().AnyAsync(a => a.Email == normalized && a.Id != currentId, ct))
            throw new ConflictException($"Já existe uma conta com o e-mail '{normalized}'.");
    }
}
