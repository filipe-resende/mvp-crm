using CrmApp.Domain.Common;

namespace CrmApp.Domain.Entities;

/// <summary>Dados editáveis de um lançamento (usados na criação e na atualização).</summary>
public sealed record LaunchData(
    string Name,
    string Status,
    string Neighborhood,
    string City,
    string State,
    string? Address,
    string? DeliveryForecast,
    decimal? PriceFrom,
    int ConstructionProgress,
    decimal? AreaMin,
    decimal? AreaMax,
    int? BedroomsMin,
    int? BedroomsMax,
    int? ParkingMin,
    int? ParkingMax,
    string? Description,
    string? CoverImageUrl,
    IReadOnlyCollection<string> Amenities,
    IReadOnlyCollection<string> Differentials,
    bool IsFeatured);

/// <summary>
/// Empreendimento (lançamento imobiliário) com dados técnicos e comerciais. O espelho de vendas é formado
/// pelas suas unidades (<see cref="LaunchUnit"/>).
/// </summary>
public sealed class Launch : Entity
{
    public string Name { get; private set; } = string.Empty;
    public string Status { get; private set; } = string.Empty;
    public string Neighborhood { get; private set; } = string.Empty;
    public string City { get; private set; } = string.Empty;
    /// <summary>UF com duas letras maiúsculas (ex.: SP).</summary>
    public string State { get; private set; } = string.Empty;
    public string? Address { get; private set; }
    /// <summary>Texto livre, como no modelo da tela (ex.: "Dezembro de 2026").</summary>
    public string? DeliveryForecast { get; private set; }
    public decimal? PriceFrom { get; private set; }
    /// <summary>Percentual de obra concluída (0 a 100).</summary>
    public int ConstructionProgress { get; private set; }
    public decimal? AreaMin { get; private set; }
    public decimal? AreaMax { get; private set; }
    public int? BedroomsMin { get; private set; }
    public int? BedroomsMax { get; private set; }
    public int? ParkingMin { get; private set; }
    public int? ParkingMax { get; private set; }
    public string? Description { get; private set; }
    public string? CoverImageUrl { get; private set; }
    public List<string> Amenities { get; private set; } = [];
    public List<string> Differentials { get; private set; } = [];
    public bool IsFeatured { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }
    public DateTimeOffset UpdatedAt { get; private set; }

    private Launch() { }

    public Launch(string id, LaunchData data, DateTimeOffset createdAt) : base(id)
    {
        CreatedAt = createdAt;
        Update(data, createdAt);
    }

    public LaunchData ToData() =>
        new(Name, Status, Neighborhood, City, State, Address, DeliveryForecast, PriceFrom, ConstructionProgress,
            AreaMin, AreaMax, BedroomsMin, BedroomsMax, ParkingMin, ParkingMax, Description, CoverImageUrl,
            Amenities, Differentials, IsFeatured);

    public void Update(LaunchData data, DateTimeOffset updatedAt)
    {
        Name = Guard.Required(data.Name, nameof(Name));
        Status = Guard.OneOf(data.Status, Catalogs.LaunchStatuses, nameof(Status));
        Neighborhood = Guard.Required(data.Neighborhood, nameof(Neighborhood));
        City = Guard.Required(data.City, nameof(City));
        State = EnsureState(data.State);
        Address = Trimmed(data.Address);
        DeliveryForecast = Trimmed(data.DeliveryForecast);
        PriceFrom = data.PriceFrom is null or >= 0
            ? data.PriceFrom
            : throw new DomainException("O preço não pode ser negativo.");
        ConstructionProgress = data.ConstructionProgress is >= 0 and <= 100
            ? data.ConstructionProgress
            : throw new DomainException("O progresso da obra deve ficar entre 0 e 100%.");
        (AreaMin, AreaMax) = EnsureRange(data.AreaMin, data.AreaMax, "metragem");
        (BedroomsMin, BedroomsMax) = EnsureRange(data.BedroomsMin, data.BedroomsMax, "dormitórios");
        (ParkingMin, ParkingMax) = EnsureRange(data.ParkingMin, data.ParkingMax, "vagas");
        Description = Trimmed(data.Description);
        CoverImageUrl = Trimmed(data.CoverImageUrl);
        Amenities = NormalizeList(data.Amenities);
        Differentials = NormalizeList(data.Differentials);
        IsFeatured = data.IsFeatured;
        UpdatedAt = updatedAt;
    }

    private static string EnsureState(string? state)
    {
        var value = Guard.Required(state, nameof(State)).ToUpperInvariant();
        return value.Length == 2 && value.All(char.IsAsciiLetterUpper)
            ? value
            : throw new DomainException($"UF '{state}' inválida. Use a sigla com duas letras (ex.: SP).");
    }

    private static (T? Min, T? Max) EnsureRange<T>(T? min, T? max, string field) where T : struct, IComparable<T>
    {
        if (min is { } a && a.CompareTo(default) < 0 || max is { } b && b.CompareTo(default) < 0)
            throw new DomainException($"Os valores de {field} não podem ser negativos.");
        if (min is { } lo && max is { } hi && lo.CompareTo(hi) > 0)
            throw new DomainException($"O mínimo de {field} não pode ser maior que o máximo.");
        return (min, max);
    }

    private static string? Trimmed(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static List<string> NormalizeList(IReadOnlyCollection<string> items) =>
        items.Select(i => i.Trim()).Where(i => i.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
}

/// <summary>Unidade de um lançamento. O conjunto das unidades forma o espelho de vendas.</summary>
public sealed class LaunchUnit : Entity
{
    public string LaunchId { get; private set; } = string.Empty;
    /// <summary>Identificação da unidade no empreendimento (ex.: "Apto 101", "Torre A - 1204").</summary>
    public string Code { get; private set; } = string.Empty;
    public decimal? Area { get; private set; }
    public decimal? Price { get; private set; }
    public string Status { get; private set; } = string.Empty;

    private LaunchUnit() { }

    public LaunchUnit(string id, string launchId, string code, decimal? area, decimal? price, string status) : base(id)
    {
        LaunchId = Guard.Required(launchId, nameof(LaunchId));
        Update(code, area, price);
        SetStatus(status);
    }

    public void Update(string code, decimal? area, decimal? price)
    {
        Code = Guard.Required(code, nameof(Code));
        Area = area is null or > 0 ? area : throw new DomainException("A área da unidade deve ser maior que zero.");
        Price = price is null or >= 0 ? price : throw new DomainException("O preço da unidade não pode ser negativo.");
    }

    public void SetStatus(string status) => Status = Guard.OneOf(status, Catalogs.LaunchUnitStatuses, nameof(Status));
}
