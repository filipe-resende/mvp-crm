using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using FluentValidation;

namespace CrmApp.Application.Features.Leads;

// ---------- Criar ----------

public sealed record CreateLeadCommand(
    string StageId, string Name, string Temperature, string Awareness, string? TypologyId, string PrimaryPhone,
    string? SecondaryPhone, string? IncomeRangeId, string OriginId, string? SourcePageId, string? ReferredBy,
    string? BrokerId, DateTimeOffset? CreatedAt, string? Email, string? Region, string? Purpose, string? BudgetRange,
    string? DownPayment, string? Timeframe, string? PaymentMethod, string? Notes, string? ManagerId = null)
    : ICommand<LeadDto>;

internal sealed class CreateLeadCommandValidator : AbstractValidator<CreateLeadCommand>
{
    public CreateLeadCommandValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(200);
        RuleFor(x => x.PrimaryPhone).NotEmpty().MaximumLength(30);
        RuleFor(x => x.StageId).NotEmpty();
        RuleFor(x => x.OriginId).NotEmpty();
        RuleFor(x => x.Temperature).In(Catalogs.Temperatures);
        RuleFor(x => x.Awareness).In(Catalogs.Awareness);
        RuleFor(x => x.Purpose).InOrNull(Catalogs.LeadPurposes);
        RuleFor(x => x.Timeframe).InOrNull(Catalogs.LeadTimeframes);
        RuleFor(x => x.PaymentMethod).InOrNull(Catalogs.PaymentMethods);
        RuleFor(x => x.Email).EmailAddress().When(x => !string.IsNullOrWhiteSpace(x.Email));
    }
}

internal sealed class CreateLeadCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock, ICurrentAccess currentAccess)
    : ICommandHandler<CreateLeadCommand, LeadDto>
{
    public async Task<LeadDto> Handle(CreateLeadCommand c, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        // Corretor: o lead que ele cadastra entra na carteira dele.
        var brokerId = access.IsBroker ? access.BrokerId : c.BrokerId;
        var data = new LeadData(c.StageId, c.Name, c.Temperature, c.Awareness, c.TypologyId, c.PrimaryPhone,
            c.SecondaryPhone, c.IncomeRangeId, c.OriginId, c.SourcePageId, c.ReferredBy, brokerId, c.Email, c.Region,
            c.Purpose, c.BudgetRange, c.DownPayment, c.Timeframe, c.PaymentMethod, c.Notes);
        await LeadReferences.EnsureAsync(unitOfWork, data, cancellationToken);

        // Equipe do lead: a do usuário; quem vê todas escolhe (ou deixa sem equipe).
        var team = access.ResolveTeam(c.ManagerId);
        await LeadReferences.EnsureTeamAsync(unitOfWork, team, cancellationToken);

        var lead = new Lead(Entity.NewId(), data, c.CreatedAt ?? clock.GetLocalNow());
        lead.AssignTeam(team);
        unitOfWork.Repository<Lead>().Add(lead);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return lead.ToDto();
    }
}

// ---------- Atualizar (PATCH parcial) ----------

public sealed record UpdateLeadCommand : ICommand<LeadDto>
{
    public string Id { get; init; } = string.Empty;
    public Optional<string> StageId { get; init; }
    public Optional<string> Name { get; init; }
    public Optional<string> Temperature { get; init; }
    public Optional<string> Awareness { get; init; }
    public Optional<string?> TypologyId { get; init; }
    public Optional<string> PrimaryPhone { get; init; }
    public Optional<string?> SecondaryPhone { get; init; }
    public Optional<string?> IncomeRangeId { get; init; }
    public Optional<string> OriginId { get; init; }
    public Optional<string?> SourcePageId { get; init; }
    public Optional<string?> ReferredBy { get; init; }
    public Optional<string?> BrokerId { get; init; }
    public Optional<string?> Email { get; init; }
    public Optional<string?> Region { get; init; }
    public Optional<string?> Purpose { get; init; }
    public Optional<string?> BudgetRange { get; init; }
    public Optional<string?> DownPayment { get; init; }
    public Optional<string?> Timeframe { get; init; }
    public Optional<string?> PaymentMethod { get; init; }
    public Optional<string?> Notes { get; init; }
    /// <summary>Trocar a equipe do lead: só gerente regional, diretor e superadmin.</summary>
    public Optional<string?> ManagerId { get; init; }
}

internal sealed class UpdateLeadCommandValidator : AbstractValidator<UpdateLeadCommand>
{
    public UpdateLeadCommandValidator()
    {
        this.WhenSent(x => x.Name, r => r.NotEmpty().MaximumLength(200));
        this.WhenSent(x => x.PrimaryPhone, r => r.NotEmpty().MaximumLength(30));
        this.WhenSent(x => x.StageId, r => r.NotEmpty());
        this.WhenSent(x => x.OriginId, r => r.NotEmpty());
        this.WhenSent(x => x.Temperature, r => r.In(Catalogs.Temperatures));
        this.WhenSent(x => x.Awareness, r => r.In(Catalogs.Awareness));
        this.WhenSent(x => x.Purpose, r => r.InOrNull(Catalogs.LeadPurposes));
        this.WhenSent(x => x.Timeframe, r => r.InOrNull(Catalogs.LeadTimeframes));
        this.WhenSent(x => x.PaymentMethod, r => r.InOrNull(Catalogs.PaymentMethods));
    }
}

internal sealed class UpdateLeadCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock, ICurrentAccess currentAccess)
    : ICommandHandler<UpdateLeadCommand, LeadDto>
{
    public async Task<LeadDto> Handle(UpdateLeadCommand c, CancellationToken cancellationToken)
    {
        var lead = await unitOfWork.GetRequiredAsync<Lead>(c.Id, cancellationToken);
        var access = await currentAccess.GetAsync(cancellationToken);
        LeadReferences.EnsureVisible(access, lead);
        if (c.ManagerId.HasValue && c.ManagerId.Value != lead.ManagerId)
        {
            access.EnsureAllTeams();
            await LeadReferences.EnsureTeamAsync(unitOfWork, c.ManagerId.Value, cancellationToken);
            lead.AssignTeam(c.ManagerId.Value);
        }
        var d = lead.ToData();
        var data = new LeadData(
            c.StageId.Or(d.StageId), c.Name.Or(d.Name), c.Temperature.Or(d.Temperature), c.Awareness.Or(d.Awareness),
            c.TypologyId.Or(d.TypologyId), c.PrimaryPhone.Or(d.PrimaryPhone), c.SecondaryPhone.Or(d.SecondaryPhone),
            c.IncomeRangeId.Or(d.IncomeRangeId), c.OriginId.Or(d.OriginId), c.SourcePageId.Or(d.SourcePageId),
            c.ReferredBy.Or(d.ReferredBy), c.BrokerId.Or(d.BrokerId), c.Email.Or(d.Email), c.Region.Or(d.Region),
            c.Purpose.Or(d.Purpose), c.BudgetRange.Or(d.BudgetRange), c.DownPayment.Or(d.DownPayment),
            c.Timeframe.Or(d.Timeframe), c.PaymentMethod.Or(d.PaymentMethod), c.Notes.Or(d.Notes));
        await LeadReferences.EnsureAsync(unitOfWork, data, cancellationToken);

        // Corretor encaminha só para um corretor (ou o gerente) da própria equipe, e fica registrado como quem encaminhou.
        if (access.IsBroker && data.BrokerId != d.BrokerId)
        {
            await LeadReferences.EnsureTeamBrokerAsync(unitOfWork, access, data.BrokerId, cancellationToken);
            lead.MarkForwardedBy(access.BrokerId!);
        }

        // Trocar o corretor (encaminhar) reinicia o prazo de 12 h para a ação do corretor.
        lead.Update(data, clock.GetLocalNow());
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return lead.ToDto();
    }
}

// ---------- Excluir ----------

public sealed record DeleteLeadCommand(string Id) : ICommand;

internal sealed class DeleteLeadCommandHandler(IUnitOfWork unitOfWork, ICurrentAccess currentAccess)
    : ICommandHandler<DeleteLeadCommand, Unit>
{
    public async Task<Unit> Handle(DeleteLeadCommand c, CancellationToken cancellationToken)
    {
        var lead = await unitOfWork.GetRequiredAsync<Lead>(c.Id, cancellationToken);
        var access = await currentAccess.GetAsync(cancellationToken);
        LeadReferences.EnsureVisible(access, lead);
        access.EnsureManagement();
        unitOfWork.Repository<Lead>().Remove(lead);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}

internal static class LeadReferences
{
    public static async Task EnsureAsync(IUnitOfWork uow, LeadData d, CancellationToken ct)
    {
        await uow.EnsureReferenceAsync<Stage>(d.StageId, "stageId", ct);
        await uow.EnsureReferenceAsync<Origin>(d.OriginId, "originId", ct);
        await uow.EnsureReferenceAsync<Typology>(d.TypologyId, "typologyId", ct);
        await uow.EnsureReferenceAsync<IncomeRange>(d.IncomeRangeId, "incomeRangeId", ct);
        await uow.EnsureReferenceAsync<SourcePage>(d.SourcePageId, "sourcePageId", ct);
        await uow.EnsureReferenceAsync<Broker>(d.BrokerId, "brokerId", ct);
    }

    /// <summary>A equipe precisa ser a conta de um gerente.</summary>
    public static async Task EnsureTeamAsync(IUnitOfWork uow, string? managerId, CancellationToken ct)
    {
        if (managerId is null) return;
        if (!await uow.Repository<Account>().AnyAsync(a => a.Id == managerId && a.Role == Catalogs.ManagerRole, ct))
            throw new DomainException($"managerId '{managerId}' não é a conta de um gerente.");
    }

    /// <summary>Destino de um encaminhamento feito pelo corretor: corretor ativo da equipe dele ou o próprio gerente.</summary>
    public static async Task EnsureTeamBrokerAsync(IUnitOfWork uow, AccessContext access, string? brokerId,
        CancellationToken ct)
    {
        if (brokerId is null) throw new ForbiddenException("O corretor não pode devolver o lead para a fila.");
        var inTeam = await uow.Repository<Account>().AnyAsync(a => a.BrokerId == brokerId && a.Status == "ativo" &&
            ((a.Role == Catalogs.BrokerRole && a.ManagerId == access.TeamId) || a.Id == access.TeamId), ct);
        if (!inTeam) throw new DomainException("Encaminhe o lead para um corretor da sua equipe.");
    }

    /// <summary>Lead de outra equipe (ou de outro corretor) responde 404, como se não existisse.</summary>
    public static void EnsureVisible(AccessContext access, Lead lead)
    {
        var visible = access.SeesAllTeams ||
                      (access.IsBroker ? lead.BrokerId is not null && lead.BrokerId == access.BrokerId
                                       : lead.ManagerId == access.TeamId);
        if (!visible) throw new NotFoundException(nameof(Lead), lead.Id);
    }
}
