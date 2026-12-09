using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.InviteCodes;

public sealed record InviteCodeDto(string Id, string Code, int Uses, int MaxUses, bool IsDefault,
    DateTimeOffset CreatedAt, DateTimeOffset? RevokedAt);

internal static class InviteCodeMapping
{
    public static InviteCodeDto ToDto(this InviteCode i) => new(i.Id, i.Code, i.Uses, i.MaxUses, i.IsDefault, i.CreatedAt, i.RevokedAt);
}

public sealed record GetInviteCodesQuery : IQuery<IReadOnlyList<InviteCodeDto>>;

public sealed record CreateInviteCodeCommand(string Code, int? Uses, int MaxUses, bool IsDefault, DateTimeOffset? CreatedAt)
    : ICommand<InviteCodeDto>;

/// <summary>PATCH: revogar (<c>revokedAt</c>), ajustar usos/limite ou o código padrão.</summary>
public sealed record UpdateInviteCodeCommand : ICommand<InviteCodeDto>
{
    public string Id { get; init; } = string.Empty;
    public Optional<int> Uses { get; init; }
    public Optional<int> MaxUses { get; init; }
    public Optional<bool> IsDefault { get; init; }
    public Optional<DateTimeOffset?> RevokedAt { get; init; }
}

internal sealed class GetInviteCodesQueryHandler(IReadDbContext db) : IQueryHandler<GetInviteCodesQuery, IReadOnlyList<InviteCodeDto>>
{
    public async Task<IReadOnlyList<InviteCodeDto>> Handle(GetInviteCodesQuery query, CancellationToken cancellationToken) =>
        (await db.Query<InviteCode>().OrderByDescending(i => i.CreatedAt).ToListAsync(cancellationToken))
        .Select(i => i.ToDto()).ToList();
}

internal sealed class CreateInviteCodeCommandValidator : AbstractValidator<CreateInviteCodeCommand>
{
    public CreateInviteCodeCommandValidator()
    {
        RuleFor(x => x.Code).NotEmpty().MaximumLength(40);
        RuleFor(x => x.MaxUses).GreaterThan(0);
        RuleFor(x => x.Uses).GreaterThanOrEqualTo(0).LessThanOrEqualTo(x => x.MaxUses).When(x => x.Uses.HasValue);
    }
}

internal sealed class CreateInviteCodeCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock, ICurrentAccess currentAccess)
    : ICommandHandler<CreateInviteCodeCommand, InviteCodeDto>
{
    public async Task<InviteCodeDto> Handle(CreateInviteCodeCommand c, CancellationToken cancellationToken)
    {
        // Convite cadastra membros: corretor não gera.
        (await currentAccess.GetAsync(cancellationToken)).EnsureManagement();
        var code = c.Code.Trim().ToUpperInvariant();
        if (await unitOfWork.Repository<InviteCode>().AnyAsync(i => i.Code == code, cancellationToken))
            throw new ConflictException($"O código '{code}' já existe.");

        var invite = new InviteCode(Entity.NewId(), code, c.Uses ?? 0, c.MaxUses, c.IsDefault, c.CreatedAt ?? clock.GetLocalNow(), null);
        unitOfWork.Repository<InviteCode>().Add(invite);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return invite.ToDto();
    }
}

internal sealed class UpdateInviteCodeCommandValidator : AbstractValidator<UpdateInviteCodeCommand>
{
    public UpdateInviteCodeCommandValidator()
    {
        this.WhenSent(x => x.Uses, r => r.GreaterThanOrEqualTo(0));
        this.WhenSent(x => x.MaxUses, r => r.GreaterThan(0));
    }
}

internal sealed class UpdateInviteCodeCommandHandler(IUnitOfWork unitOfWork, ICurrentAccess currentAccess)
    : ICommandHandler<UpdateInviteCodeCommand, InviteCodeDto>
{
    public async Task<InviteCodeDto> Handle(UpdateInviteCodeCommand c, CancellationToken cancellationToken)
    {
        (await currentAccess.GetAsync(cancellationToken)).EnsureManagement();
        var invite = await unitOfWork.GetRequiredAsync<InviteCode>(c.Id, cancellationToken);
        invite.Update(c.Uses.Or(invite.Uses), c.MaxUses.Or(invite.MaxUses), c.IsDefault.Or(invite.IsDefault),
            c.RevokedAt.Or(invite.RevokedAt));
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return invite.ToDto();
    }
}
