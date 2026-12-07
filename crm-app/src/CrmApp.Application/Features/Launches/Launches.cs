using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.Launches;

/// <summary>Resumo do espelho de vendas: quantidade de unidades por status.</summary>
public sealed record LaunchUnitSummaryDto(int Total, int Available, int Reserved, int Sold)
{
    public static readonly LaunchUnitSummaryDto Empty = new(0, 0, 0, 0);
}

public sealed record LaunchDto(string Id, string Name, string Status, string Neighborhood, string City, string State,
    string? Address, string? DeliveryForecast, decimal? PriceFrom, int ConstructionProgress, decimal? AreaMin,
    decimal? AreaMax, int? BedroomsMin, int? BedroomsMax, int? ParkingMin, int? ParkingMax, string? Description,
    string? CoverImageUrl, IReadOnlyList<string> Amenities, IReadOnlyList<string> Differentials, bool IsFeatured,
    LaunchUnitSummaryDto Units, DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt);

public sealed record LaunchUnitDto(string Id, string LaunchId, string Code, decimal? Area, decimal? Price, string Status);

internal static class LaunchMapping
{
    public static LaunchDto ToDto(this Launch l, LaunchUnitSummaryDto units) =>
        new(l.Id, l.Name, l.Status, l.Neighborhood, l.City, l.State, l.Address, l.DeliveryForecast, l.PriceFrom,
            l.ConstructionProgress, l.AreaMin, l.AreaMax, l.BedroomsMin, l.BedroomsMax, l.ParkingMin, l.ParkingMax,
            l.Description, l.CoverImageUrl, l.Amenities, l.Differentials, l.IsFeatured, units, l.CreatedAt, l.UpdatedAt);

    public static LaunchUnitDto ToDto(this LaunchUnit u) => new(u.Id, u.LaunchId, u.Code, u.Area, u.Price, u.Status);
}

// ---------- Lançamentos: consultas ----------

/// <summary>Lançamentos (destaques primeiro, depois por nome), com o resumo do espelho de vendas.</summary>
public sealed record GetLaunchesQuery(string? Status) : IQuery<IReadOnlyList<LaunchDto>>;

public sealed record GetLaunchByIdQuery(string Id) : IQuery<LaunchDto>;

internal sealed class LaunchQueryHandlers(IReadDbContext db) :
    IQueryHandler<GetLaunchesQuery, IReadOnlyList<LaunchDto>>,
    IQueryHandler<GetLaunchByIdQuery, LaunchDto>
{
    public async Task<IReadOnlyList<LaunchDto>> Handle(GetLaunchesQuery q, CancellationToken cancellationToken)
    {
        var launches = db.Query<Launch>();
        if (q.Status is not null) launches = launches.Where(l => l.Status == q.Status);
        var rows = await launches.OrderByDescending(l => l.IsFeatured).ThenBy(l => l.Name).ToListAsync(cancellationToken);

        var summaries = await LaunchRules.SummarizeUnitsAsync(db, rows.Select(l => l.Id).ToList(), cancellationToken);
        return rows.Select(l => l.ToDto(summaries.GetValueOrDefault(l.Id, LaunchUnitSummaryDto.Empty))).ToList();
    }

    public async Task<LaunchDto> Handle(GetLaunchByIdQuery q, CancellationToken cancellationToken)
    {
        var launch = await db.Query<Launch>().FirstOrDefaultAsync(l => l.Id == q.Id, cancellationToken)
                     ?? throw new NotFoundException(nameof(Launch), q.Id);
        var summaries = await LaunchRules.SummarizeUnitsAsync(db, [launch.Id], cancellationToken);
        return launch.ToDto(summaries.GetValueOrDefault(launch.Id, LaunchUnitSummaryDto.Empty));
    }
}

// ---------- Lançamentos: comandos ----------

/// <summary>
/// Cadastra um lançamento. Padrões: status <c>em-construcao</c>, UF <c>SP</c>, progresso 0%, sem destaque.
/// </summary>
public sealed record CreateLaunchCommand(string Name, string? Status, string Neighborhood, string City, string? State,
    string? Address, string? DeliveryForecast, decimal? PriceFrom, int? ConstructionProgress, decimal? AreaMin,
    decimal? AreaMax, int? BedroomsMin, int? BedroomsMax, int? ParkingMin, int? ParkingMax, string? Description,
    string? CoverImageUrl, IReadOnlyList<string>? Amenities, IReadOnlyList<string>? Differentials, bool? IsFeatured)
    : ICommand<LaunchDto>;

/// <summary>PATCH parcial do lançamento: só os campos enviados são alterados.</summary>
public sealed record UpdateLaunchCommand : ICommand<LaunchDto>
{
    public string Id { get; init; } = string.Empty;
    public Optional<string> Name { get; init; }
    public Optional<string> Status { get; init; }
    public Optional<string> Neighborhood { get; init; }
    public Optional<string> City { get; init; }
    public Optional<string> State { get; init; }
    public Optional<string?> Address { get; init; }
    public Optional<string?> DeliveryForecast { get; init; }
    public Optional<decimal?> PriceFrom { get; init; }
    public Optional<int> ConstructionProgress { get; init; }
    public Optional<decimal?> AreaMin { get; init; }
    public Optional<decimal?> AreaMax { get; init; }
    public Optional<int?> BedroomsMin { get; init; }
    public Optional<int?> BedroomsMax { get; init; }
    public Optional<int?> ParkingMin { get; init; }
    public Optional<int?> ParkingMax { get; init; }
    public Optional<string?> Description { get; init; }
    public Optional<string?> CoverImageUrl { get; init; }
    public Optional<IReadOnlyList<string>> Amenities { get; init; }
    public Optional<IReadOnlyList<string>> Differentials { get; init; }
    public Optional<bool> IsFeatured { get; init; }
}

/// <summary>Exclui o lançamento e, junto, todas as suas unidades (409 se houver propostas comerciais dele).</summary>
public sealed record DeleteLaunchCommand(string Id) : ICommand;

internal sealed class CreateLaunchCommandValidator : AbstractValidator<CreateLaunchCommand>
{
    public CreateLaunchCommandValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(200);
        RuleFor(x => x.Status).InOrNull(Catalogs.LaunchStatuses);
        RuleFor(x => x.Neighborhood).NotEmpty().MaximumLength(120);
        RuleFor(x => x.City).NotEmpty().MaximumLength(120);
        RuleFor(x => x.State).Length(2).When(x => x.State is not null);
        RuleFor(x => x.Address).MaximumLength(300);
        RuleFor(x => x.DeliveryForecast).MaximumLength(60);
        RuleFor(x => x.PriceFrom).GreaterThanOrEqualTo(0).When(x => x.PriceFrom.HasValue);
        RuleFor(x => x.ConstructionProgress).InclusiveBetween(0, 100).When(x => x.ConstructionProgress.HasValue);
        RuleFor(x => x.Description).MaximumLength(4000);
        RuleFor(x => x.CoverImageUrl).MaximumLength(1000).Must(LaunchRules.BeHttpUrl)
            .WithMessage("Informe uma URL http(s) válida para a imagem de capa.");
    }
}

internal sealed class UpdateLaunchCommandValidator : AbstractValidator<UpdateLaunchCommand>
{
    public UpdateLaunchCommandValidator()
    {
        this.WhenSent(x => x.Name, r => r.NotEmpty().MaximumLength(200));
        this.WhenSent(x => x.Status, r => r.In(Catalogs.LaunchStatuses));
        this.WhenSent(x => x.Neighborhood, r => r.NotEmpty().MaximumLength(120));
        this.WhenSent(x => x.City, r => r.NotEmpty().MaximumLength(120));
        this.WhenSent(x => x.State, r => r.NotEmpty().Length(2));
        this.WhenSent(x => x.Address, r => r.MaximumLength(300));
        this.WhenSent(x => x.DeliveryForecast, r => r.MaximumLength(60));
        this.WhenSent(x => x.ConstructionProgress, r => r.InclusiveBetween(0, 100));
        this.WhenSent(x => x.Description, r => r.MaximumLength(4000));
        this.WhenSent(x => x.CoverImageUrl, r => r.MaximumLength(1000).Must(LaunchRules.BeHttpUrl)
            .WithMessage("Informe uma URL http(s) válida para a imagem de capa."));
        this.WhenSent(x => x.Amenities, r => r.NotNull());
        this.WhenSent(x => x.Differentials, r => r.NotNull());
    }
}

internal sealed class CreateLaunchCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock)
    : ICommandHandler<CreateLaunchCommand, LaunchDto>
{
    public async Task<LaunchDto> Handle(CreateLaunchCommand c, CancellationToken cancellationToken)
    {
        var launch = new Launch(Entity.NewId(),
            new LaunchData(c.Name, c.Status ?? "em-construcao", c.Neighborhood, c.City, c.State ?? "SP", c.Address,
                c.DeliveryForecast, c.PriceFrom, c.ConstructionProgress ?? 0, c.AreaMin, c.AreaMax, c.BedroomsMin,
                c.BedroomsMax, c.ParkingMin, c.ParkingMax, c.Description, c.CoverImageUrl, c.Amenities ?? [],
                c.Differentials ?? [], c.IsFeatured ?? false),
            clock.GetLocalNow());
        await LaunchRules.EnsureUniqueNameAsync(unitOfWork, launch, cancellationToken);

        unitOfWork.Repository<Launch>().Add(launch);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return launch.ToDto(LaunchUnitSummaryDto.Empty);
    }
}

internal sealed class UpdateLaunchCommandHandler(IUnitOfWork unitOfWork, IReadDbContext db, TimeProvider clock)
    : ICommandHandler<UpdateLaunchCommand, LaunchDto>
{
    public async Task<LaunchDto> Handle(UpdateLaunchCommand c, CancellationToken cancellationToken)
    {
        var launch = await unitOfWork.GetRequiredAsync<Launch>(c.Id, cancellationToken);
        var current = launch.ToData();
        launch.Update(new LaunchData(
            c.Name.Or(current.Name), c.Status.Or(current.Status), c.Neighborhood.Or(current.Neighborhood),
            c.City.Or(current.City), c.State.Or(current.State), c.Address.Or(current.Address),
            c.DeliveryForecast.Or(current.DeliveryForecast), c.PriceFrom.Or(current.PriceFrom),
            c.ConstructionProgress.Or(current.ConstructionProgress), c.AreaMin.Or(current.AreaMin),
            c.AreaMax.Or(current.AreaMax), c.BedroomsMin.Or(current.BedroomsMin), c.BedroomsMax.Or(current.BedroomsMax),
            c.ParkingMin.Or(current.ParkingMin), c.ParkingMax.Or(current.ParkingMax),
            c.Description.Or(current.Description), c.CoverImageUrl.Or(current.CoverImageUrl),
            c.Amenities.HasValue ? c.Amenities.Value : current.Amenities,
            c.Differentials.HasValue ? c.Differentials.Value : current.Differentials,
            c.IsFeatured.Or(current.IsFeatured)), clock.GetLocalNow());
        if (c.Name.HasValue) await LaunchRules.EnsureUniqueNameAsync(unitOfWork, launch, cancellationToken);

        await unitOfWork.SaveChangesAsync(cancellationToken);
        var summaries = await LaunchRules.SummarizeUnitsAsync(db, [launch.Id], cancellationToken);
        return launch.ToDto(summaries.GetValueOrDefault(launch.Id, LaunchUnitSummaryDto.Empty));
    }
}

internal sealed class DeleteLaunchCommandHandler(IUnitOfWork unitOfWork) : ICommandHandler<DeleteLaunchCommand, Unit>
{
    public async Task<Unit> Handle(DeleteLaunchCommand c, CancellationToken cancellationToken)
    {
        var launch = await unitOfWork.GetRequiredAsync<Launch>(c.Id, cancellationToken);
        if (await unitOfWork.Repository<Proposal>().AnyAsync(p => p.LaunchId == launch.Id, cancellationToken))
            throw new ConflictException(
                $"O lançamento '{launch.Name}' tem propostas comerciais. Exclua as propostas antes de excluir o lançamento.");
        unitOfWork.Repository<Launch>().Remove(launch); // as unidades saem em cascata (FK)
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}

// ---------- Unidades (espelho de vendas) ----------

/// <summary>Unidades em ordem de código. Filtros: launchId e status (disponivel|reservada|vendida).</summary>
public sealed record GetLaunchUnitsQuery(string? LaunchId, string? Status) : IQuery<IReadOnlyList<LaunchUnitDto>>;

public sealed record GetLaunchUnitByIdQuery(string Id) : IQuery<LaunchUnitDto>;

internal sealed class LaunchUnitQueryHandlers(IReadDbContext db) :
    IQueryHandler<GetLaunchUnitsQuery, IReadOnlyList<LaunchUnitDto>>,
    IQueryHandler<GetLaunchUnitByIdQuery, LaunchUnitDto>
{
    public async Task<IReadOnlyList<LaunchUnitDto>> Handle(GetLaunchUnitsQuery q, CancellationToken cancellationToken)
    {
        var units = db.Query<LaunchUnit>();
        if (q.LaunchId is not null) units = units.Where(u => u.LaunchId == q.LaunchId);
        if (q.Status is not null) units = units.Where(u => u.Status == q.Status);
        var rows = await units.OrderBy(u => u.LaunchId).ThenBy(u => u.Code).ToListAsync(cancellationToken);
        return rows.Select(u => u.ToDto()).ToList();
    }

    public async Task<LaunchUnitDto> Handle(GetLaunchUnitByIdQuery q, CancellationToken cancellationToken) =>
        (await db.Query<LaunchUnit>().FirstOrDefaultAsync(u => u.Id == q.Id, cancellationToken)
         ?? throw new NotFoundException(nameof(LaunchUnit), q.Id)).ToDto();
}

/// <summary>Adiciona uma unidade ao espelho de vendas. Status inicial: <c>disponivel</c>.</summary>
public sealed record CreateLaunchUnitCommand(string LaunchId, string Code, decimal? Area, decimal? Price, string? Status)
    : ICommand<LaunchUnitDto>;

/// <summary>PATCH parcial da unidade: reservar/vender/liberar (<c>status</c>) ou corrigir código, área e preço.</summary>
public sealed record UpdateLaunchUnitCommand : ICommand<LaunchUnitDto>
{
    public string Id { get; init; } = string.Empty;
    public Optional<string> Code { get; init; }
    public Optional<decimal?> Area { get; init; }
    public Optional<decimal?> Price { get; init; }
    public Optional<string> Status { get; init; }
}

public sealed record DeleteLaunchUnitCommand(string Id) : ICommand;

internal sealed class CreateLaunchUnitCommandValidator : AbstractValidator<CreateLaunchUnitCommand>
{
    public CreateLaunchUnitCommandValidator()
    {
        RuleFor(x => x.LaunchId).NotEmpty();
        RuleFor(x => x.Code).NotEmpty().MaximumLength(30);
        RuleFor(x => x.Area).GreaterThan(0).When(x => x.Area.HasValue);
        RuleFor(x => x.Price).GreaterThanOrEqualTo(0).When(x => x.Price.HasValue);
        RuleFor(x => x.Status).InOrNull(Catalogs.LaunchUnitStatuses);
    }
}

internal sealed class UpdateLaunchUnitCommandValidator : AbstractValidator<UpdateLaunchUnitCommand>
{
    public UpdateLaunchUnitCommandValidator()
    {
        this.WhenSent(x => x.Code, r => r.NotEmpty().MaximumLength(30));
        this.WhenSent(x => x.Status, r => r.In(Catalogs.LaunchUnitStatuses));
    }
}

internal sealed class CreateLaunchUnitCommandHandler(IUnitOfWork unitOfWork)
    : ICommandHandler<CreateLaunchUnitCommand, LaunchUnitDto>
{
    public async Task<LaunchUnitDto> Handle(CreateLaunchUnitCommand c, CancellationToken cancellationToken)
    {
        await unitOfWork.EnsureReferenceAsync<Launch>(c.LaunchId, "launchId", cancellationToken);
        var unit = new LaunchUnit(Entity.NewId(), c.LaunchId, c.Code, c.Area, c.Price, c.Status ?? "disponivel");
        await LaunchRules.EnsureUniqueCodeAsync(unitOfWork, unit, cancellationToken);

        unitOfWork.Repository<LaunchUnit>().Add(unit);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return unit.ToDto();
    }
}

internal sealed class UpdateLaunchUnitCommandHandler(IUnitOfWork unitOfWork)
    : ICommandHandler<UpdateLaunchUnitCommand, LaunchUnitDto>
{
    public async Task<LaunchUnitDto> Handle(UpdateLaunchUnitCommand c, CancellationToken cancellationToken)
    {
        var unit = await unitOfWork.GetRequiredAsync<LaunchUnit>(c.Id, cancellationToken);
        unit.Update(c.Code.Or(unit.Code), c.Area.Or(unit.Area), c.Price.Or(unit.Price));
        if (c.Status.HasValue) unit.SetStatus(c.Status.Value);
        if (c.Code.HasValue) await LaunchRules.EnsureUniqueCodeAsync(unitOfWork, unit, cancellationToken);

        await unitOfWork.SaveChangesAsync(cancellationToken);
        return unit.ToDto();
    }
}

internal sealed class DeleteLaunchUnitCommandHandler(IUnitOfWork unitOfWork) : ICommandHandler<DeleteLaunchUnitCommand, Unit>
{
    public async Task<Unit> Handle(DeleteLaunchUnitCommand c, CancellationToken cancellationToken)
    {
        var unit = await unitOfWork.GetRequiredAsync<LaunchUnit>(c.Id, cancellationToken);
        unitOfWork.Repository<LaunchUnit>().Remove(unit);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}

internal static class LaunchRules
{
    public static bool BeHttpUrl(string? url) =>
        string.IsNullOrWhiteSpace(url) ||
        Uri.TryCreate(url.Trim(), UriKind.Absolute, out var uri) && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps);

    /// <summary>Conta as unidades de cada lançamento por status (uma consulta agrupada).</summary>
    public static async Task<Dictionary<string, LaunchUnitSummaryDto>> SummarizeUnitsAsync(IReadDbContext db,
        IReadOnlyCollection<string> launchIds, CancellationToken ct)
    {
        var counts = await db.Query<LaunchUnit>()
            .Where(u => launchIds.Contains(u.LaunchId))
            .GroupBy(u => new { u.LaunchId, u.Status })
            .Select(g => new { g.Key.LaunchId, g.Key.Status, Count = g.Count() })
            .ToListAsync(ct);

        return counts.GroupBy(c => c.LaunchId).ToDictionary(g => g.Key, g =>
        {
            int Of(string status) => g.Where(c => c.Status == status).Sum(c => c.Count);
            return new LaunchUnitSummaryDto(g.Sum(c => c.Count), Of("disponivel"), Of("reservada"), Of("vendida"));
        });
    }

    /// <summary>Dois lançamentos não podem ter o mesmo nome (409).</summary>
    public static async Task EnsureUniqueNameAsync(IUnitOfWork uow, Launch launch, CancellationToken ct)
    {
        if (await uow.Repository<Launch>().AnyAsync(l => l.Name == launch.Name && l.Id != launch.Id, ct))
            throw new ConflictException($"Já existe um lançamento chamado '{launch.Name}'.");
    }

    /// <summary>O código da unidade é único dentro do lançamento (409).</summary>
    public static async Task EnsureUniqueCodeAsync(IUnitOfWork uow, LaunchUnit unit, CancellationToken ct)
    {
        if (await uow.Repository<LaunchUnit>().AnyAsync(
                u => u.LaunchId == unit.LaunchId && u.Code == unit.Code && u.Id != unit.Id, ct))
            throw new ConflictException($"Já existe a unidade '{unit.Code}' neste lançamento.");
    }
}
