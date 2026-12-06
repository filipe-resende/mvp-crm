using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.Accounts;

public sealed record AccountDto(string Id, string Name, string? Email, string Role, string Status, string? Phone,
    string? Creci, DateTimeOffset CreatedAt, string? BrokerId, string? UserId, DateTimeOffset? PasswordResetRequestedAt);

internal static class AccountMapping
{
    public static AccountDto ToDto(this Account a) => new(a.Id, a.Name, a.Email, a.Role, a.Status, a.Phone, a.Creci,
        a.CreatedAt, a.BrokerId, a.UserId, a.PasswordResetRequestedAt);
}

// ---------- Consultas ----------

public sealed record GetAccountsQuery(string? Status, string? Role) : IQuery<IReadOnlyList<AccountDto>>;

public sealed record GetAccountByIdQuery(string Id) : IQuery<AccountDto>;

internal sealed class AccountQueryHandlers(IReadDbContext db) :
    IQueryHandler<GetAccountsQuery, IReadOnlyList<AccountDto>>,
    IQueryHandler<GetAccountByIdQuery, AccountDto>
{
    public async Task<IReadOnlyList<AccountDto>> Handle(GetAccountsQuery q, CancellationToken cancellationToken)
    {
        var accounts = db.Query<Account>();
        if (q.Status is not null) accounts = accounts.Where(a => a.Status == q.Status);
        if (q.Role is not null) accounts = accounts.Where(a => a.Role == q.Role);
        return (await accounts.OrderBy(a => a.Name).ToListAsync(cancellationToken)).Select(a => a.ToDto()).ToList();
    }

    public async Task<AccountDto> Handle(GetAccountByIdQuery q, CancellationToken cancellationToken) =>
        (await db.Query<Account>().FirstOrDefaultAsync(a => a.Id == q.Id, cancellationToken)
         ?? throw new NotFoundException(nameof(Account), q.Id)).ToDto();
}

// ---------- Criar ----------

/// <summary>Cadastro manual de membro (já pode vir ativo).</summary>
public sealed record CreateAccountCommand(string Name, string? Email, string Role, string? Status, string? Phone,
    string? Creci, string? BrokerId, DateTimeOffset? CreatedAt) : ICommand<AccountDto>;

internal sealed class CreateAccountCommandValidator : AbstractValidator<CreateAccountCommand>
{
    public CreateAccountCommandValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(200);
        RuleFor(x => x.Email).EmailAddress().When(x => !string.IsNullOrWhiteSpace(x.Email));
        RuleFor(x => x.Role).In(Catalogs.AccountRoles);
        RuleFor(x => x.Status).InOrNull(Catalogs.AccountStatuses);
    }
}

internal sealed class CreateAccountCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock)
    : ICommandHandler<CreateAccountCommand, AccountDto>
{
    public async Task<AccountDto> Handle(CreateAccountCommand c, CancellationToken cancellationToken)
    {
        await AccountRules.EnsureUniqueEmailAsync(unitOfWork, c.Email, null, cancellationToken);
        await unitOfWork.EnsureReferenceAsync<Broker>(c.BrokerId, "brokerId", cancellationToken);

        var account = new Account(Entity.NewId(), c.Name, c.Email, c.Role, c.Status ?? "ativo", c.Phone, c.Creci,
            c.CreatedAt ?? clock.GetLocalNow(), c.BrokerId, null, null);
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

internal sealed class UpdateAccountCommandHandler(IUnitOfWork unitOfWork) : ICommandHandler<UpdateAccountCommand, AccountDto>
{
    public async Task<AccountDto> Handle(UpdateAccountCommand c, CancellationToken cancellationToken)
    {
        var a = await unitOfWork.GetRequiredAsync<Account>(c.Id, cancellationToken);
        if (c.Email.HasValue) await AccountRules.EnsureUniqueEmailAsync(unitOfWork, c.Email.Value, a.Id, cancellationToken);
        if (c.BrokerId.HasValue) await unitOfWork.EnsureReferenceAsync<Broker>(c.BrokerId.Value, "brokerId", cancellationToken);

        a.Update(c.Name.Or(a.Name), c.Email.Or(a.Email), c.Role.Or(a.Role), c.Status.Or(a.Status), c.Phone.Or(a.Phone),
            c.Creci.Or(a.Creci), c.BrokerId.Or(a.BrokerId), c.PasswordResetRequestedAt.Or(a.PasswordResetRequestedAt));
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return a.ToDto();
    }
}

// ---------- Excluir ----------

public sealed record DeleteAccountCommand(string Id) : ICommand;

internal sealed class DeleteAccountCommandHandler(IUnitOfWork unitOfWork) : ICommandHandler<DeleteAccountCommand, Unit>
{
    public async Task<Unit> Handle(DeleteAccountCommand c, CancellationToken cancellationToken)
    {
        var account = await unitOfWork.GetRequiredAsync<Account>(c.Id, cancellationToken);
        unitOfWork.Repository<Account>().Remove(account);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}

internal static class AccountRules
{
    public static async Task EnsureUniqueEmailAsync(IUnitOfWork uow, string? email, string? currentId, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(email)) return;
        var normalized = email.Trim().ToLowerInvariant();
        if (await uow.Repository<Account>().AnyAsync(a => a.Email == normalized && a.Id != currentId, ct))
            throw new ConflictException($"Já existe uma conta com o e-mail '{normalized}'.");
    }
}
