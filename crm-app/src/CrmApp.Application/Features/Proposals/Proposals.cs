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
/// <remarks>
/// <c>images</c> só vem preenchido no detalhe (<c>GET /proposals/{id}</c>); na listagem vem vazio e
/// <c>imageCount</c> informa quantas imagens a proposta tem.
/// </remarks>
public sealed record ProposalDto(string Id, string Table, string Status, string? LaunchId, string DevelopmentName,
    string Unit, string? Typology, string? ParkingSpaces, string? LeadId, string ClientName, string? ClientPhone,
    string BrokerId, decimal? ListPrice, decimal SalePrice, bool ItbiBonus, string? Notes,
    ProposalSimulationDto? Simulation, IReadOnlyList<ProposalScenarioDto> Scenarios, int ImageCount,
    IReadOnlyList<ProposalImageDto> Images, DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt);

public sealed record ProposalSignalDto(decimal Value, string? Month, bool Annual);

public sealed record ProposalSimulationDto(string? Program, string? Amortization, decimal? ClientIncome,
    decimal? AppraisalValue, decimal? FinancedPercent, decimal ActValue, string? DeliveryForecast,
    IReadOnlyList<ProposalSignalDto> Signals, int InstallmentCount, int ConstructionMonths, string InstallmentStart,
    string? InstallmentStartMonth);

public sealed record ProposalScenarioDto(string Title, string? Highlight, decimal? DownPayment, decimal? Financing,
    string? DownPaymentDetail, decimal? PostKeyInstallment, string System, string? Note);

public sealed record ProposalImageDto(string Id, string FileName, string DataUrl);

/// <summary>Imagem enviada no POST/PATCH: nome do arquivo e data URL (JPG, PNG ou WEBP).</summary>
public sealed record ProposalImageInput(string? FileName, string DataUrl);

internal static class ProposalMapping
{
    public static ProposalDto ToDto(this Proposal p, Launch? launch, Lead? lead, int imageCount,
        IReadOnlyList<ProposalImage> images) =>
        new(p.Id, p.Table, p.Status, p.LaunchId, launch?.Name ?? p.DevelopmentName ?? string.Empty, p.Unit, p.Typology,
            p.ParkingSpaces, p.LeadId, lead?.Name ?? p.ClientName ?? string.Empty,
            lead is null ? p.ClientPhone : lead.PrimaryPhone, p.BrokerId, p.ListPrice, p.SalePrice, p.ItbiBonus,
            p.Notes, p.Simulation?.ToDto(), p.Scenarios.Select(ToDto).ToList(), imageCount,
            images.Select(i => new ProposalImageDto(i.Id, i.FileName, i.DataUrl)).ToList(), p.CreatedAt, p.UpdatedAt);

    private static ProposalSimulationDto ToDto(this ProposalSimulation s) =>
        new(s.Program, s.Amortization, s.ClientIncome, s.AppraisalValue, s.FinancedPercent, s.ActValue,
            s.DeliveryForecast, s.Signals.Select(g => new ProposalSignalDto(g.Value, g.Month, g.Annual)).ToList(),
            s.InstallmentCount, s.ConstructionMonths, s.InstallmentStart, s.InstallmentStartMonth);

    private static ProposalScenarioDto ToDto(ProposalScenario c) =>
        new(c.Title, c.Highlight, c.DownPayment, c.Financing, c.DownPaymentDetail, c.PostKeyInstallment, c.System, c.Note);

    public static ProposalSimulation? ToDomain(this ProposalSimulationDto? s) => s is null
        ? null
        : new ProposalSimulation(s.Program, s.Amortization, s.ClientIncome, s.AppraisalValue, s.FinancedPercent,
            s.ActValue, s.DeliveryForecast, (s.Signals ?? []).Select(g => new ProposalSignal(g.Value, g.Month, g.Annual)).ToList(),
            s.InstallmentCount, s.ConstructionMonths, s.InstallmentStart, s.InstallmentStartMonth);

    public static IReadOnlyList<ProposalScenario>? ToDomain(this IReadOnlyList<ProposalScenarioDto>? scenarios) =>
        scenarios?.Select(c => new ProposalScenario(c.Title, c.Highlight, c.DownPayment, c.Financing,
            c.DownPaymentDetail, c.PostKeyInstallment, c.System, c.Note)).ToList();
}

// ---------- Consultas ----------

/// <summary>Propostas da mais recente para a mais antiga. Filtros opcionais por corretor, tabela, status, lead e lançamento.</summary>
public sealed record GetProposalsQuery(string? BrokerId, string? Table, string? Status, string? LeadId, string? LaunchId)
    : IQuery<IReadOnlyList<ProposalDto>>;

public sealed record GetProposalByIdQuery(string Id) : IQuery<ProposalDto>;

internal sealed class ProposalQueryHandlers(IReadDbContext db, ICurrentAccess currentAccess) :
    IQueryHandler<GetProposalsQuery, IReadOnlyList<ProposalDto>>,
    IQueryHandler<GetProposalByIdQuery, ProposalDto>
{
    public async Task<IReadOnlyList<ProposalDto>> Handle(GetProposalsQuery q, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var proposals = db.Query<Proposal>();
        // Corretor: só as propostas dele.
        if (access.IsBroker) proposals = proposals.Where(p => p.BrokerId == access.BrokerId);
        if (q.BrokerId is not null) proposals = proposals.Where(p => p.BrokerId == q.BrokerId);
        if (q.Table is not null) proposals = proposals.Where(p => p.Table == q.Table);
        if (q.Status is not null) proposals = proposals.Where(p => p.Status == q.Status);
        if (q.LeadId is not null) proposals = proposals.Where(p => p.LeadId == q.LeadId);
        if (q.LaunchId is not null) proposals = proposals.Where(p => p.LaunchId == q.LaunchId);

        var rows = await proposals.OrderByDescending(p => p.CreatedAt).ThenBy(p => p.Id).ToListAsync(cancellationToken);
        return await ProposalRules.ToDtosAsync(db, rows, includeImages: false, cancellationToken);
    }

    public async Task<ProposalDto> Handle(GetProposalByIdQuery q, CancellationToken cancellationToken)
    {
        var proposal = await db.Query<Proposal>().FirstOrDefaultAsync(p => p.Id == q.Id, cancellationToken)
                       ?? throw new NotFoundException(nameof(Proposal), q.Id);
        ProposalRules.EnsureOwnedByBroker(await currentAccess.GetAsync(cancellationToken), proposal);
        return (await ProposalRules.ToDtosAsync(db, [proposal], includeImages: true, cancellationToken))[0];
    }
}

// ---------- Comandos ----------

/// <summary>
/// Cria uma proposta. Informe <c>launchId</c> ou <c>developmentName</c>, e <c>leadId</c> ou <c>clientName</c>.
/// Sem <c>brokerId</c>, usa o corretor do lead. Status inicial: <c>enviada</c>.
/// </summary>
public sealed record CreateProposalCommand(string Table, string? LaunchId, string? DevelopmentName, string Unit,
    string? Typology, string? ParkingSpaces, string? LeadId, string? ClientName, string? ClientPhone, string? BrokerId,
    decimal? ListPrice, decimal SalePrice, bool? ItbiBonus, string? Notes, string? Status,
    ProposalSimulationDto? Simulation = null, IReadOnlyList<ProposalScenarioDto>? Scenarios = null,
    IReadOnlyList<ProposalImageInput>? Images = null) : ICommand<ProposalDto>;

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
    public Optional<ProposalSimulationDto?> Simulation { get; init; }
    public Optional<IReadOnlyList<ProposalScenarioDto>> Scenarios { get; init; }
    /// <summary>Quando enviada, substitui todas as imagens da proposta (lista vazia remove todas).</summary>
    public Optional<IReadOnlyList<ProposalImageInput>> Images { get; init; }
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
        RuleFor(x => x.Scenarios).Must(BeValidScenarios!).When(x => x.Scenarios is not null)
            .WithMessage(ScenarioMessage);
        RuleFor(x => x.Images).Must(BeValidImages!).When(x => x.Images is not null).WithMessage(ImageMessage);
    }

    internal const string ScenarioMessage = "Cada cenário precisa de título (até 120 caracteres) e textos de até 200 caracteres.";
    internal const string ImageMessage = "Envie no máximo 6 imagens.";

    internal static bool BeValidScenarios(IReadOnlyList<ProposalScenarioDto> scenarios) =>
        scenarios.All(c => c.Title is { Length: > 0 and <= 120 } && (c.Highlight?.Length ?? 0) <= 200
                           && (c.DownPaymentDetail?.Length ?? 0) <= 200 && (c.Note?.Length ?? 0) <= 200);

    internal static bool BeValidImages(IReadOnlyList<ProposalImageInput> images) =>
        images.Count <= ProposalImage.MaxImages && images.All(i => (i.FileName?.Length ?? 0) <= 200);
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
        this.WhenSent(x => x.Scenarios, r => r.NotNull()
            .Must(CreateProposalCommandValidator.BeValidScenarios).WithMessage(CreateProposalCommandValidator.ScenarioMessage));
        this.WhenSent(x => x.Images, r => r.NotNull()
            .Must(CreateProposalCommandValidator.BeValidImages).WithMessage(CreateProposalCommandValidator.ImageMessage));
    }
}

internal sealed class CreateProposalCommandHandler(IUnitOfWork unitOfWork, IReadDbContext db, TimeProvider clock, ICurrentAccess currentAccess)
    : ICommandHandler<CreateProposalCommand, ProposalDto>
{
    public async Task<ProposalDto> Handle(CreateProposalCommand c, CancellationToken cancellationToken)
    {
        await unitOfWork.EnsureReferenceAsync<Launch>(c.LaunchId, "launchId", cancellationToken);
        await unitOfWork.EnsureReferenceAsync<Lead>(c.LeadId, "leadId", cancellationToken);
        var lead = c.LeadId is null ? null : await unitOfWork.Repository<Lead>().GetByIdAsync(c.LeadId, cancellationToken);
        var access = await currentAccess.GetAsync(cancellationToken);
        // Corretor: a proposta é sempre dele e só pode vincular um lead dele.
        if (access.IsBroker && lead is not null && lead.BrokerId != access.BrokerId)
            throw new DomainException("Só é possível vincular um lead seu à proposta.");
        var brokerId = (access.IsBroker ? access.BrokerId : null) ?? c.BrokerId ?? lead?.BrokerId
            ?? throw new DomainException("O lead não tem corretor: informe o corretor que criou a proposta.");
        await unitOfWork.EnsureReferenceAsync<Broker>(brokerId, "brokerId", cancellationToken);

        var proposal = new Proposal(Entity.NewId(),
            new ProposalData(c.Table, c.LaunchId, c.DevelopmentName, c.Unit, c.Typology, c.ParkingSpaces, c.LeadId,
                c.ClientName, c.ClientPhone, brokerId, c.ListPrice, c.SalePrice, c.ItbiBonus ?? false, c.Notes,
                c.Simulation.ToDomain(), c.Scenarios.ToDomain()),
            c.Status ?? "enviada", clock.GetLocalNow());

        unitOfWork.Repository<Proposal>().Add(proposal);
        ProposalRules.AddImages(unitOfWork, proposal.Id, c.Images ?? []);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return (await ProposalRules.ToDtosAsync(db, [proposal], includeImages: true, cancellationToken))[0];
    }
}

internal sealed class UpdateProposalCommandHandler(IUnitOfWork unitOfWork, IReadDbContext db, TimeProvider clock, ICurrentAccess currentAccess)
    : ICommandHandler<UpdateProposalCommand, ProposalDto>
{
    public async Task<ProposalDto> Handle(UpdateProposalCommand c, CancellationToken cancellationToken)
    {
        var proposal = await unitOfWork.GetRequiredAsync<Proposal>(c.Id, cancellationToken);
        var access = await currentAccess.GetAsync(cancellationToken);
        ProposalRules.EnsureOwnedByBroker(access, proposal);
        if (access.IsBroker && c.BrokerId.HasValue && c.BrokerId.Value != access.BrokerId)
            throw new ForbiddenException("O corretor não pode passar a proposta para outro corretor.");
        if (access.IsBroker && c.LeadId.HasValue && c.LeadId.Value is { } leadId
            && (await unitOfWork.Repository<Lead>().GetByIdAsync(leadId, cancellationToken))?.BrokerId != access.BrokerId)
            throw new DomainException("Só é possível vincular um lead seu à proposta.");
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
            c.ItbiBonus.Or(current.ItbiBonus), c.Notes.Or(current.Notes),
            c.Simulation.HasValue ? c.Simulation.Value.ToDomain() : current.Simulation,
            c.Scenarios.HasValue ? c.Scenarios.Value.ToDomain() : current.Scenarios), now);
        if (c.Status.HasValue) proposal.SetStatus(c.Status.Value, now);

        if (c.Images.HasValue)
        {
            var images = unitOfWork.Repository<ProposalImage>();
            foreach (var old in await images.ListAsync(i => i.ProposalId == proposal.Id, cancellationToken)) images.Remove(old);
            ProposalRules.AddImages(unitOfWork, proposal.Id, c.Images.Value);
        }

        await unitOfWork.SaveChangesAsync(cancellationToken);
        return (await ProposalRules.ToDtosAsync(db, [proposal], includeImages: true, cancellationToken))[0];
    }
}

internal sealed class DeleteProposalCommandHandler(IUnitOfWork unitOfWork, ICurrentAccess currentAccess) : ICommandHandler<DeleteProposalCommand, Unit>
{
    public async Task<Unit> Handle(DeleteProposalCommand c, CancellationToken cancellationToken)
    {
        var proposal = await unitOfWork.GetRequiredAsync<Proposal>(c.Id, cancellationToken);
        ProposalRules.EnsureOwnedByBroker(await currentAccess.GetAsync(cancellationToken), proposal);
        unitOfWork.Repository<Proposal>().Remove(proposal);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}

internal static class ProposalRules
{
    /// <summary>Corretor só enxerga as propostas dele: as dos outros são tratadas como inexistentes (404).</summary>
    public static void EnsureOwnedByBroker(AccessContext access, Proposal proposal)
    {
        if (access.IsBroker && proposal.BrokerId != access.BrokerId)
            throw new NotFoundException(nameof(Proposal), proposal.Id);
    }

    /// <summary>Resolve lançamentos e leads vinculados com duas consultas (uma por tabela), mantendo a ordem.</summary>
    public static void AddImages(IUnitOfWork unitOfWork, string proposalId, IReadOnlyList<ProposalImageInput> images)
    {
        if (images.Count > ProposalImage.MaxImages)
            throw new DomainException($"Envie no máximo {ProposalImage.MaxImages} imagens.");
        var repository = unitOfWork.Repository<ProposalImage>();
        for (var position = 0; position < images.Count; position++)
            repository.Add(new ProposalImage(Entity.NewId(), proposalId, position, images[position].FileName ?? string.Empty,
                images[position].DataUrl ?? string.Empty));
    }

    /// <summary>
    /// Resolve lançamentos e leads vinculados (uma consulta por tabela), conta as imagens e, se pedido, as carrega.
    /// Na listagem as imagens não são lidas, para não trafegar megabytes de data URLs.
    /// </summary>
    public static async Task<IReadOnlyList<ProposalDto>> ToDtosAsync(IReadDbContext db, IReadOnlyList<Proposal> proposals,
        bool includeImages, CancellationToken ct)
    {
        var launchIds = proposals.Select(p => p.LaunchId).OfType<string>().Distinct().ToList();
        var leadIds = proposals.Select(p => p.LeadId).OfType<string>().Distinct().ToList();

        var launches = launchIds.Count == 0
            ? []
            : await db.Query<Launch>().Where(l => launchIds.Contains(l.Id)).ToDictionaryAsync(l => l.Id, ct);
        var leads = leadIds.Count == 0
            ? []
            : await db.Query<Lead>().Where(l => leadIds.Contains(l.Id)).ToDictionaryAsync(l => l.Id, ct);

        var ids = proposals.Select(p => p.Id).ToList();
        var imageCounts = await db.Query<ProposalImage>().Where(i => ids.Contains(i.ProposalId))
            .GroupBy(i => i.ProposalId).Select(g => new { g.Key, Count = g.Count() })
            .ToDictionaryAsync(g => g.Key, g => g.Count, ct);
        var images = includeImages
            ? (await db.Query<ProposalImage>().Where(i => ids.Contains(i.ProposalId)).OrderBy(i => i.Position).ToListAsync(ct))
                .ToLookup(i => i.ProposalId)
            : null;

        return proposals.Select(p => p.ToDto(
            p.LaunchId is null ? null : launches.GetValueOrDefault(p.LaunchId),
            p.LeadId is null ? null : leads.GetValueOrDefault(p.LeadId),
            imageCounts.GetValueOrDefault(p.Id),
            images is null ? [] : images[p.Id].ToList())).ToList();
    }
}
