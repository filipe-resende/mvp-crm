using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Abstractions.Services;
using CrmApp.Application.Common;
using CrmApp.Domain.Entities;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.Users;

/// <summary>
/// Usuário sem a senha: o hash nunca sai da API. <c>MustChangePassword</c>: a senha foi definida por outra pessoa e
/// precisa ser trocada antes de usar o sistema (as demais rotas respondem 403 até lá).
/// </summary>
public sealed record UserDto(string Id, string Name, string Email, string Role, string? Phone, string? Creci,
    bool WhatsappConnected, bool MustChangePassword);

internal static class UserMapping
{
    public static UserDto ToDto(this User u) =>
        new(u.Id, u.Name, u.Email, u.Role, u.Phone, u.Creci, u.WhatsappConnected, u.MustChangePassword);
}

// ---------- Login ----------

/// <summary>
/// O que o usuário enxerga: cargo da conta da Equipe, equipe (<c>TeamId</c> = id da conta do gerente) e cadastro de
/// corretor. <c>SeesAllTeams</c> = gerente regional, diretor ou superadmin.
/// </summary>
public sealed record AccessDto(string AccountId, string Role, string? TeamId, string? BrokerId, bool SeesAllTeams);

/// <summary>Resposta do login: token JWT (Bearer), dados do usuário e o acesso (null se o login não tem conta na Equipe).</summary>
public sealed record LoginResponse(string AccessToken, string TokenType, DateTimeOffset ExpiresAt, UserDto User,
    AccessDto? Access);

/// <summary>Autentica por e-mail e senha comparando o hash; devolve um JWT.</summary>
public sealed record LoginQuery(string Email, string Password) : IQuery<LoginResponse>;

internal sealed class LoginQueryValidator : AbstractValidator<LoginQuery>
{
    public LoginQueryValidator()
    {
        RuleFor(x => x.Email).NotEmpty().EmailAddress();
        RuleFor(x => x.Password).NotEmpty();
    }
}

internal sealed class LoginQueryHandler(IReadDbContext db, IPasswordHasher hasher, ITokenService tokens, LoginThrottle throttle)
    : IQueryHandler<LoginQuery, LoginResponse>
{
    public async Task<LoginResponse> Handle(LoginQuery query, CancellationToken cancellationToken)
    {
        var email = query.Email.Trim().ToLowerInvariant();
        throttle.EnsureAllowed(email);
        var user = await db.Query<User>().FirstOrDefaultAsync(u => u.Email == email, cancellationToken);

        // Sem usuário, verifica contra um hash fictício para o tempo de resposta não revelar se o e-mail existe.
        var valid = hasher.Verify(query.Password, user?.PasswordHash ?? DummyHash);
        if (user is null || !valid)
        {
            throttle.RegisterFailure(email);
            throw new UnauthorizedException("E-mail ou senha inválidos.");
        }
        throttle.RegisterSuccess(email);

        var account = await db.Query<Account>().FirstOrDefaultAsync(a => a.UserId == user.Id, cancellationToken);
        if (account is not null && account.Status != "ativo")
            throw new UnauthorizedException("Sua conta não está ativa. Fale com o seu gerente.");

        return LoginResponses.Create(tokens, user, account);
    }

    // Hash PBKDF2 válido no formato, que não corresponde a nenhuma senha real.
    private const string DummyHash = "PBKDF2$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
}

internal static class LoginResponses
{
    public static LoginResponse Create(ITokenService tokens, User user, Account? account)
    {
        var token = tokens.CreateAccessToken(user);
        return new LoginResponse(token.Token, "Bearer", token.ExpiresAt, user.ToDto(),
            account is null ? null : new AccessDto(account.Id, account.Role, account.TeamId, account.BrokerId, account.SeesAllTeams));
    }
}

// ---------- Usuário autenticado ----------

public sealed record GetCurrentUserQuery : IQuery<UserDto>;

internal sealed class GetCurrentUserQueryHandler(IReadDbContext db, ICurrentUser currentUser)
    : IQueryHandler<GetCurrentUserQuery, UserDto>
{
    public async Task<UserDto> Handle(GetCurrentUserQuery query, CancellationToken cancellationToken)
    {
        var id = currentUser.Id ?? throw new UnauthorizedException("Usuário não autenticado.");
        return (await db.Query<User>().FirstOrDefaultAsync(u => u.Id == id, cancellationToken)
                ?? throw new UnauthorizedException("Usuário do token não existe mais.")).ToDto();
    }
}

// ---------- Consulta ----------

public sealed record GetUserByIdQuery(string Id) : IQuery<UserDto>;

internal sealed class GetUserByIdQueryHandler(IReadDbContext db) : IQueryHandler<GetUserByIdQuery, UserDto>
{
    public async Task<UserDto> Handle(GetUserByIdQuery query, CancellationToken cancellationToken) =>
        (await db.Query<User>().FirstOrDefaultAsync(u => u.Id == query.Id, cancellationToken)
         ?? throw new NotFoundException(nameof(User), query.Id)).ToDto();
}

// ---------- Perfil (PATCH) ----------

public sealed record UpdateUserCommand : ICommand<UserDto>
{
    public string Id { get; init; } = string.Empty;
    public Optional<string> Name { get; init; }
    public Optional<string> Email { get; init; }
    public Optional<string?> Phone { get; init; }
    public Optional<string?> Creci { get; init; }
    public Optional<bool> WhatsappConnected { get; init; }
}

internal sealed class UpdateUserCommandValidator : AbstractValidator<UpdateUserCommand>
{
    public UpdateUserCommandValidator()
    {
        this.WhenSent(x => x.Name, r => r.NotEmpty().MaximumLength(200));
        this.WhenSent(x => x.Email, r => r.NotEmpty().EmailAddress());
    }
}

internal sealed class UpdateUserCommandHandler(IUnitOfWork unitOfWork, ICurrentUser currentUser, ICurrentAccess currentAccess)
    : ICommandHandler<UpdateUserCommand, UserDto>
{
    public async Task<UserDto> Handle(UpdateUserCommand c, CancellationToken cancellationToken)
    {
        UserAccess.EnsureSelf(currentUser, c.Id);
        var user = await unitOfWork.GetRequiredAsync<User>(c.Id, cancellationToken);
        var email = c.Email.Or(user.Email).Trim().ToLowerInvariant();
        // O e-mail de acesso do corretor só muda pela gerência.
        if (email != user.Email && (await currentAccess.GetAsync(cancellationToken)).IsBroker)
            throw new ForbiddenException("Para alterar o e-mail de acesso, contate o seu gerente.");
        if (email != user.Email &&
            await unitOfWork.Repository<User>().AnyAsync(u => u.Email == email && u.Id != user.Id, cancellationToken))
            throw new ConflictException($"Já existe um usuário com o e-mail '{email}'.");

        user.UpdateProfile(c.Name.Or(user.Name), email, c.Phone.Or(user.Phone), c.Creci.Or(user.Creci));
        if (c.WhatsappConnected.HasValue) user.SetWhatsappConnected(c.WhatsappConnected.Value);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return user.ToDto();
    }
}

// ---------- Troca de senha ----------

/// <summary>
/// Troca a senha do próprio usuário. Gera um novo carimbo de segurança (os tokens anteriores deixam de valer) e devolve
/// um login novo, para a sessão continuar.
/// </summary>
public sealed record ChangePasswordCommand(string CurrentPassword, string NewPassword) : ICommand<LoginResponse>
{
    public string Id { get; init; } = string.Empty;
}

internal sealed class ChangePasswordCommandValidator : AbstractValidator<ChangePasswordCommand>
{
    public ChangePasswordCommandValidator()
    {
        RuleFor(x => x.CurrentPassword).NotEmpty();
        RuleFor(x => x.NewPassword).NotEmpty().MinimumLength(8).MaximumLength(128)
            .NotEqual(x => x.CurrentPassword).WithMessage("A nova senha deve ser diferente da atual.");
    }
}

internal sealed class ChangePasswordCommandHandler(IUnitOfWork unitOfWork, IPasswordHasher hasher, ICurrentUser currentUser,
    ITokenService tokens) : ICommandHandler<ChangePasswordCommand, LoginResponse>
{
    public async Task<LoginResponse> Handle(ChangePasswordCommand c, CancellationToken cancellationToken)
    {
        UserAccess.EnsureSelf(currentUser, c.Id);
        var user = await unitOfWork.GetRequiredAsync<User>(c.Id, cancellationToken);
        if (!hasher.Verify(c.CurrentPassword, user.PasswordHash))
            throw new ValidationException([new FluentValidation.Results.ValidationFailure("currentPassword", "A senha atual informada não confere.")]);

        // A senha padrão de cadastro não pode virar a senha definitiva.
        if (c.NewPassword == Accounts.AccountRules.DefaultPassword)
            throw new ValidationException([new FluentValidation.Results.ValidationFailure("newPassword", "Escolha uma senha diferente da senha padrão.")]);

        user.ChangePassword(hasher.Hash(c.NewPassword));
        var account = (await unitOfWork.Repository<Account>().ListAsync(a => a.UserId == user.Id, cancellationToken)).FirstOrDefault();
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return LoginResponses.Create(tokens, user, account);
    }
}

internal static class UserAccess
{
    /// <summary>Perfil e senha só podem ser alterados pelo próprio usuário.</summary>
    public static void EnsureSelf(ICurrentUser currentUser, string userId)
    {
        if (currentUser.Id != userId)
            throw new ForbiddenException("Você só pode alterar o seu próprio usuário.");
    }
}
