using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.Proposals;

/// <summary>
/// Proposta com o empreendimento e o cliente já resolvidos: com vínculo, <c>developmentName</c> vem do lançamento
/// e <c>clientName</c>/<c>clientPhone</c> vêm do lead; sem vínculo, do texto livre gravado na proposta.
/// </summary>
public sealed record ProposalDto(string Id, string Table, string Status, string? LaunchId, string DevelopmentName,
    string Unit, string? Typology, string? ParkingSpaces, string? LeadId, string ClientName, string? ClientPhone,
    string BrokerId, decimal? ListPrice, decimal SalePrice, bool ItbiBonus, string? Notes, DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt);

internal static class ProposalMapping
{
    public static ProposalDto ToDto(this Proposal p, Launch? launch, Lead? lead) =>
        new(p.Id, p.Table, p.Status, p.LaunchId, launch?.Name ?? p.DevelopmentName ?? string.Empty, p.Unit, p.Typology,
            p.ParkingSpaces, p.LeadId, lead?.Name ?? p.ClientName ?? string.Empty,
            lead is null ? p.ClientPhone : lead.PrimaryPhone, p.BrokerId, p.ListPrice, p.SalePrice, p.ItbiBonus,
            p.Notes, p.CreatedAt, p.UpdatedAt);
}

// ---------- Consultas ----------

/// <summary>Propostas da mais recente para a mais antiga. Filtros opcionais por corretor, tabela, status, lead e lançamento.</summary>
public sealed record GetProposalsQuery(string? BrokerId, string? Table, string? Status, string? LeadId, string? LaunchId)
    : IQuery<IReadOnlyList<ProposalDto>>;

public sealed record GetProposalByIdQuery(string Id) : IQuery<ProposalDto>;

internal sealed class ProposalQueryHandlers(IReadDbContext db) :
    IQueryHandler<GetProposalsQuery, IReadOnlyList<ProposalDto>>,
    IQueryHandler<GetProposalByIdQuery, ProposalDto>
{
    public async Task<IReadOnlyList<ProposalDto>> Handle(GetProposalsQuery q, CancellationToken cancellationToken)
    {
        var proposals = db.Query<Proposal>();
        if (q.BrokerId is not null) proposals = proposals.Where(p => p.BrokerId == q.BrokerId);
        if (q.Table is not null) proposals = proposals.Where(p => p.Table == q.Table);
        if (q.Status is not null) proposals = proposals.Where(p => p.Status == q.Status);
        if (q.LeadId is not null) proposals = proposals.Where(p => p.LeadId == q.LeadId);
        if (q.LaunchId is not null) proposals = proposals.Where(p => p.LaunchId == q.LaunchId);

        var rows = await proposals.OrderByDescending(p => p.CreatedAt).ThenBy(p => p.Id).ToListAsync(cancellationToken);
        return await ProposalRules.ToDtosAsync(db, rows, cancellationToken);
    }

    public async Task<ProposalDto> Handle(GetProposalByIdQuery q, CancellationToken cancellationToken)
    {
        var proposal = await db.Query<Proposal>().FirstOrDefaultAsync(p => p.Id == q.Id, cancellationToken)
                       ?? throw new NotFoundException(nameof(Proposal), q.Id);
        return (await ProposalRules.ToDtosAsync(db, [proposal], cancellationToken))[0];
    }
}

// ---------- Comandos ----------

/// <summary>
/// Cria uma proposta. Informe <c>launchId</c> ou <c>developmentName</c>, e <c>leadId</c> ou <c>clientName</c>.
/// Sem <c>brokerId</c>, usa o corretor do lead. Status inicial: <c>enviada</c>.
/// </summary>
public sealed record CreateProposalCommand(string Table, string? LaunchId, string? DevelopmentName, string Unit,
    string? Typology, string? ParkingSpaces, string? LeadId, string? ClientName, string? ClientPhone, string? BrokerId,
    decimal? ListPrice, decimal SalePrice, bool? ItbiBonus, string? Notes, string? Status) : ICommand<ProposalDto>;

/// <summary>PATCH parcial: mudar o status (aceita, recusada...) ou corrigir qualquer dado da proposta.</summary>
public sealed record UpdateProposalCommand : ICommand<ProposalDto>
{
    public string Id { get; init; } = string.Empty;
    public Optional<string> Table { get; init; }
    public Optional<string> Status { get; init; }
    public Optional<string?> LaunchId { get; init; }
    public Optional<string?> DevelopmentName { get; init; }
    public Optional<string> Unit { get; init; }
    public Optional<string?> Typology { get; init; }
    public Optional<string?> ParkingSpaces { get; init; }
    public Optional<string?> LeadId { get; init; }
    public Optional<string?> ClientName { get; init; }
    public Optional<string?> ClientPhone { get; init; }
    public Optional<string> BrokerId { get; init; }
    public Optional<decimal?> ListPrice { get; init; }
    public Optional<decimal> SalePrice { get; init; }
    public Optional<bool> ItbiBonus { get; init; }
    public Optional<string?> Notes { get; init; }
}

public sealed record DeleteProposalCommand(string Id) : ICommand;

internal sealed class CreateProposalCommandValidator : AbstractValidator<CreateProposalCommand>
{
    public CreateProposalCommandValidator()
    {
        RuleFor(x => x.Table).In(Catalogs.ProposalTables);
        RuleFor(x => x.Status).InOrNull(Catalogs.ProposalStatuses);
        RuleFor(x => x.DevelopmentName).NotEmpty().WithMessage("Informe o lançamento ou o nome do empreendimento.")
            .MaximumLength(200).When(x => x.LaunchId is null);
        RuleFor(x => x.Unit).NotEmpty().MaximumLength(100);
        RuleFor(x => x.Typology).MaximumLength(200);
        RuleFor(x => x.ParkingSpaces).MaximumLength(100);
        RuleFor(x => x.ClientName).NotEmpty().WithMessage("Informe o lead ou o nome do cliente.")
            .MaximumLength(200).When(x => x.LeadId is null);
        RuleFor(x => x.ClientPhone).MaximumLength(30);
        RuleFor(x => x.BrokerId).NotEmpty().When(x => x.LeadId is null)
            .WithMessage("Informe o corretor que criou a proposta.");
        RuleFor(x => x.SalePrice).GreaterThan(0);
        RuleFor(x => x.ListPrice).GreaterThanOrEqualTo(x => x.SalePrice).When(x => x.ListPrice.HasValue)
            .WithMessage("O valor de tabela não pode ser menor que o valor de venda.");
        RuleFor(x => x.Notes).MaximumLength(2000);
    }
}

internal sealed class UpdateProposalCommandValidator : AbstractValidator<UpdateProposalCommand>
{
    public UpdateProposalCommandValidator()
    {
        this.WhenSent(x => x.Table, r => r.In(Catalogs.ProposalTables));
        this.WhenSent(x => x.Status, r => r.In(Catalogs.ProposalStatuses));
        this.WhenSent(x => x.DevelopmentName, r => r.MaximumLength(200));
        this.WhenSent(x => x.Unit, r => r.NotEmpty().MaximumLength(100));
        this.WhenSent(x => x.Typology, r => r.MaximumLength(200));
        this.WhenSent(x => x.ParkingSpaces, r => r.MaximumLength(100));
        this.WhenSent(x => x.ClientName, r => r.MaximumLength(200));
        this.WhenSent(x => x.ClientPhone, r => r.MaximumLength(30));
        this.WhenSent(x => x.BrokerId, r => r.NotEmpty());
        this.WhenSent(x => x.SalePrice, r => r.GreaterThan(0));
        this.WhenSent(x => x.Notes, r => r.MaximumLength(2000));
    }
}

internal sealed class CreateProposalCommandHandler(IUnitOfWork unitOfWork, IReadDbContext db, TimeProvider clock)
    : ICommandHandler<CreateProposalCommand, ProposalDto>
{
    public async Task<ProposalDto> Handle(CreateProposalCommand c, CancellationToken cancellationToken)
    {
        await unitOfWork.EnsureReferenceAsync<Launch>(c.LaunchId, "launchId", cancellationToken);
        await unitOfWork.EnsureReferenceAsync<Lead>(c.LeadId, "leadId", cancellationToken);
        var lead = c.LeadId is null ? null : await unitOfWork.Repository<Lead>().GetByIdAsync(c.LeadId, cancellationToken);
        var brokerId = c.BrokerId ?? lead?.BrokerId
            ?? throw new DomainException("O lead não tem corretor: informe o corretor que criou a proposta.");
        await unitOfWork.EnsureReferenceAsync<Broker>(brokerId, "brokerId", cancellationToken);

        var proposal = new Proposal(Entity.NewId(),
            new ProposalData(c.Table, c.LaunchId, c.DevelopmentName, c.Unit, c.Typology, c.ParkingSpaces, c.LeadId,
                c.ClientName, c.ClientPhone, brokerId, c.ListPrice, c.SalePrice, c.ItbiBonus ?? false, c.Notes),
            c.Status ?? "enviada", clock.GetLocalNow());

        unitOfWork.Repository<Proposal>().Add(proposal);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return (await ProposalRules.ToDtosAsync(db, [proposal], cancellationToken))[0];
    }
}

internal sealed class UpdateProposalCommandHandler(IUnitOfWork unitOfWork, IReadDbContext db, TimeProvider clock)
    : ICommandHandler<UpdateProposalCommand, ProposalDto>
{
    public async Task<ProposalDto> Handle(UpdateProposalCommand c, CancellationToken cancellationToken)
    {
        var proposal = await unitOfWork.GetRequiredAsync<Proposal>(c.Id, cancellationToken);
        var current = proposal.ToData();
        var now = clock.GetLocalNow();

        if (c.LaunchId.HasValue) await unitOfWork.EnsureReferenceAsync<Launch>(c.LaunchId.Value, "launchId", cancellationToken);
        if (c.LeadId.HasValue) await unitOfWork.EnsureReferenceAsync<Lead>(c.LeadId.Value, "leadId", cancellationToken);
        if (c.BrokerId.HasValue) await unitOfWork.EnsureReferenceAsync<Broker>(c.BrokerId.Value, "brokerId", cancellationToken);

        proposal.Update(new ProposalData(
            c.Table.Or(current.Table), c.LaunchId.Or(current.LaunchId), c.DevelopmentName.Or(current.DevelopmentName),
            c.Unit.Or(current.Unit), c.Typology.Or(current.Typology), c.ParkingSpaces.Or(current.ParkingSpaces),
            c.LeadId.Or(current.LeadId), c.ClientName.Or(current.ClientName), c.ClientPhone.Or(current.ClientPhone),
            c.BrokerId.Or(current.BrokerId), c.ListPrice.Or(current.ListPrice), c.SalePrice.Or(current.SalePrice),
            c.ItbiBonus.Or(current.ItbiBonus), c.Notes.Or(current.Notes)), now);
        if (c.Status.HasValue) proposal.SetStatus(c.Status.Value, now);

        await unitOfWork.SaveChangesAsync(cancellationToken);
        return (await ProposalRules.ToDtosAsync(db, [proposal], cancellationToken))[0];
    }
}

internal sealed class DeleteProposalCommandHandler(IUnitOfWork unitOfWork) : ICommandHandler<DeleteProposalCommand, Unit>
{
    public async Task<Unit> Handle(DeleteProposalCommand c, CancellationToken cancellationToken)
    {
        var proposal = await unitOfWork.GetRequiredAsync<Proposal>(c.Id, cancellationToken);
        unitOfWork.Repository<Proposal>().Remove(proposal);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}

internal static class ProposalRules
{
    /// <summary>Resolve lançamentos e leads vinculados com duas consultas (uma por tabela), mantendo a ordem.</summary>
    public static async Task<IReadOnlyList<ProposalDto>> ToDtosAsync(IReadDbContext db, IReadOnlyList<Proposal> proposals,
        CancellationToken ct)
    {
        var launchIds = proposals.Select(p => p.LaunchId).OfType<string>().Distinct().ToList();
        var leadIds = proposals.Select(p => p.LeadId).OfType<string>().Distinct().ToList();

        var launches = launchIds.Count == 0
            ? []
            : await db.Query<Launch>().Where(l => launchIds.Contains(l.Id)).ToDictionaryAsync(l => l.Id, ct);
        var leads = leadIds.Count == 0
            ? []
            : await db.Query<Lead>().Where(l => leadIds.Contains(l.Id)).ToDictionaryAsync(l => l.Id, ct);

        return proposals.Select(p => p.ToDto(
            p.LaunchId is null ? null : launches.GetValueOrDefault(p.LaunchId),
            p.LeadId is null ? null : leads.GetValueOrDefault(p.LeadId))).ToList();
    }
}
