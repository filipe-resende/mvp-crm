using CrmApp.Domain.Common;

namespace CrmApp.Domain.Entities;

/// <summary>Dados editáveis de um lead (usados na criação e na atualização).</summary>
public sealed record LeadData(
    string StageId,
    string Name,
    string Temperature,
    string Awareness,
    string? TypologyId,
    string PrimaryPhone,
    string? SecondaryPhone,
    string? IncomeRangeId,
    string OriginId,
    string? SourcePageId,
    string? ReferredBy,
    string? BrokerId,
    string? Email,
    string? Region,
    string? Purpose,
    string? BudgetRange,
    string? DownPayment,
    string? Timeframe,
    string? PaymentMethod,
    string? Notes);

/// <summary>Lead ativo no pipeline.</summary>
public sealed class Lead : Entity
{
    public string StageId { get; private set; } = string.Empty;
    public string Name { get; private set; } = string.Empty;
    public string Temperature { get; private set; } = string.Empty;
    public string Awareness { get; private set; } = string.Empty;
    public string? TypologyId { get; private set; }
    public string PrimaryPhone { get; private set; } = string.Empty;
    public string? SecondaryPhone { get; private set; }
    public string? IncomeRangeId { get; private set; }
    public string OriginId { get; private set; } = string.Empty;
    public string? SourcePageId { get; private set; }
    public string? ReferredBy { get; private set; }
    public string? BrokerId { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }
    public string? Email { get; private set; }
    public string? Region { get; private set; }
    public string? Purpose { get; private set; }
    public string? BudgetRange { get; private set; }
    public string? DownPayment { get; private set; }
    public string? Timeframe { get; private set; }
    public string? PaymentMethod { get; private set; }
    public string? Notes { get; private set; }

    /// <summary>Id do lead na origem externa (ex.: <c>l:123...</c> do Meta Ads); impede importar a mesma linha duas vezes.</summary>
    public string? ExternalId { get; private set; }

    /// <summary>Equipe dona do lead (id da conta do gerente). Null = sem equipe (só os cargos que veem tudo enxergam).</summary>
    public string? ManagerId { get; private set; }
    /// <summary>Planilha do Meta Ads de onde o lead foi importado (ID no Google); null nos demais.</summary>
    public string? SourceSheetId { get; private set; }

    /// <summary>
    /// Quando o corretor atual recebeu o lead (encaminhamento manual ou início do atendimento); null sem corretor. Conta
    /// o prazo para agendar com o lead.
    /// </summary>
    public DateTimeOffset? AssignedAt { get; private set; }

    /// <summary>Quando o lead voltou para a fila (oferta recusada/vencida ou sem agendamento no prazo de 6 dias).</summary>
    public DateTimeOffset? ReturnedToPoolAt { get; private set; }

    /// <summary>Corretor de quem o lead voltou, para a roleta não devolvê-lo ao mesmo corretor.</summary>
    public string? ReturnedFromBrokerId { get; private set; }

    /// <summary>Corretor que encaminhou o lead a outro corretor (aba "Encaminhados por mim" do corretor).</summary>
    public string? ForwardedByBrokerId { get; private set; }

    /// <summary>
    /// Corretor a quem a roleta ofereceu o lead. O lead só passa a ser dele (<see cref="BrokerId"/>) quando ele inicia o
    /// atendimento; sem iniciar no prazo (<see cref="OfferTimeout"/>), a oferta passa para o próximo da vez.
    /// </summary>
    public string? OfferedToBrokerId { get; private set; }

    /// <summary>Quando a oferta atual foi feita.</summary>
    public DateTimeOffset? OfferedAt { get; private set; }

    /// <summary>Prazo para o corretor iniciar o atendimento de um lead oferecido pela roleta.</summary>
    public static readonly TimeSpan OfferTimeout = TimeSpan.FromMinutes(1);

    private Lead() { }

    public Lead(string id, LeadData data, DateTimeOffset createdAt) : base(id)
    {
        CreatedAt = createdAt;
        Update(data);
        if (BrokerId is not null) AssignedAt = createdAt;
    }

    public LeadData ToData() => new(StageId, Name, Temperature, Awareness, TypologyId, PrimaryPhone, SecondaryPhone,
        IncomeRangeId, OriginId, SourcePageId, ReferredBy, BrokerId, Email, Region, Purpose, BudgetRange,
        DownPayment, Timeframe, PaymentMethod, Notes);

    /// <summary>Vincula o id externo uma única vez (importação).</summary>
    public void AssignTeam(string? managerId) => ManagerId = string.IsNullOrWhiteSpace(managerId) ? null : managerId;

    public void MarkImportedFrom(string sheetId) => SourceSheetId = Guard.Required(sheetId, nameof(SourceSheetId));

    public void LinkExternalId(string externalId)
    {
        if (ExternalId is not null) throw new DomainException("O lead já tem id externo.");
        ExternalId = Guard.Required(externalId, nameof(ExternalId));
    }

    /// <summary>Atribui o corretor (distribuição automática pela Roleta do Dia) e marca o início do prazo de ação.</summary>
    public void AssignBroker(string brokerId, DateTimeOffset now)
    {
        BrokerId = Guard.Required(brokerId, nameof(BrokerId));
        AssignedAt = now;
    }

    /// <summary>Roleta oferece o lead ao corretor da vez (o lead continua sem corretor até ele iniciar o atendimento).</summary>
    public void Offer(string brokerId, DateTimeOffset now)
    {
        if (BrokerId is not null) throw new DomainException("O lead já está com um corretor.");
        OfferedToBrokerId = Guard.Required(brokerId, nameof(brokerId));
        OfferedAt = now;
    }

    /// <summary>
    /// "Iniciar atendimento": o lead passa a ser do corretor a quem foi oferecido e vai para
    /// <paramref name="firstContactStageId"/> (Tentativa de Contato).
    /// </summary>
    public void AcceptOffer(string brokerId, string firstContactStageId, DateTimeOffset now)
    {
        if (OfferedToBrokerId != brokerId)
            throw new DomainException("Este lead não está mais oferecido a você: o prazo acabou ou ele passou para outro corretor.");
        BrokerId = brokerId;
        AssignedAt = now;
        StageId = Guard.Required(firstContactStageId, nameof(firstContactStageId));
        ClearOffer();
    }

    /// <summary>
    /// Corretor puxa da fila um lead que a roleta já lhe ofereceu (histórico em "Lead Recebido"): passa a ser dele, como
    /// no aceite. Não vale se o lead está agora oferecido a outro corretor dentro do prazo.
    /// </summary>
    public void PullFromPool(string brokerId, string firstContactStageId, DateTimeOffset now)
    {
        if (BrokerId is not null || StageId != Catalogs.PoolStageId)
            throw new DomainException("Este lead já está em atendimento com outro corretor.");
        if (OfferedToBrokerId is not null && OfferedToBrokerId != brokerId && !IsOfferExpired(now))
            throw new DomainException("Este lead está oferecido a outro corretor agora. Tente de novo em 1 minuto.");
        BrokerId = Guard.Required(brokerId, nameof(brokerId));
        AssignedAt = now;
        StageId = Guard.Required(firstContactStageId, nameof(firstContactStageId));
        ClearOffer();
    }

    /// <summary>
    /// Oferta recusada ("passar para o próximo") ou vencida: o lead volta à fila e a roleta prefere outro corretor na
    /// próxima oferta.
    /// </summary>
    public void EndOffer(DateTimeOffset now)
    {
        if (OfferedToBrokerId is null) return;
        ReturnedFromBrokerId = OfferedToBrokerId;
        // Conta como volta à fila hoje: a roleta automática oferece de novo mesmo lead de outro dia.
        ReturnedToPoolAt = now;
        ClearOffer();
    }

    public bool IsOfferExpired(DateTimeOffset now) => OfferedAt is { } at && now - at >= OfferTimeout;

    private void ClearOffer()
    {
        OfferedToBrokerId = null;
        OfferedAt = null;
    }

    /// <summary>Registra o corretor que passou o lead adiante; ele continua vendo o lead, só para consulta.</summary>
    public void MarkForwardedBy(string brokerId) => ForwardedByBrokerId = Guard.Required(brokerId, nameof(brokerId));

    /// <summary>
    /// Devolve o lead à fila (Encaminhar, sem corretor) porque o corretor não agendou no prazo; registra o motivo nas
    /// observações.
    /// </summary>
    public void ReturnToPool(DateTimeOffset now, string note)
    {
        StageId = Catalogs.PoolStageId;
        ReturnedFromBrokerId = BrokerId;
        BrokerId = null;
        AssignedAt = null;
        ReturnedToPoolAt = now;
        Notes = AppendNote(Notes, note);
    }

    private static string AppendNote(string? notes, string note)
    {
        var text = string.IsNullOrWhiteSpace(notes) ? note : $"{notes.TrimEnd()}\n{note}";
        return text.Length <= MaxNotesLength ? text : text[^MaxNotesLength..];
    }

    /// <summary>Tamanho da coluna <c>Notes</c>.</summary>
    public const int MaxNotesLength = 4000;

    /// <summary>
    /// Atualiza os dados. Quando o corretor muda, <paramref name="now"/> reinicia o prazo de ação
    /// (<see cref="AssignedAt"/>); sem corretor, o prazo é apagado.
    /// </summary>
    public void Update(LeadData data, DateTimeOffset? now = null)
    {
        var previousBrokerId = BrokerId;
        StageId = Guard.Required(data.StageId, nameof(StageId));
        Name = Guard.Required(data.Name, nameof(Name));
        Temperature = Guard.OneOf(data.Temperature, Catalogs.Temperatures, nameof(Temperature));
        Awareness = Guard.OneOf(data.Awareness, Catalogs.Awareness, nameof(Awareness));
        TypologyId = data.TypologyId;
        PrimaryPhone = Guard.Required(data.PrimaryPhone, nameof(PrimaryPhone));
        SecondaryPhone = data.SecondaryPhone;
        IncomeRangeId = data.IncomeRangeId;
        OriginId = Guard.Required(data.OriginId, nameof(OriginId));
        SourcePageId = data.SourcePageId;
        ReferredBy = data.ReferredBy;
        BrokerId = data.BrokerId;
        Email = data.Email?.Trim().ToLowerInvariant();
        Region = data.Region;
        Purpose = Guard.OneOfOrNull(data.Purpose, Catalogs.LeadPurposes, nameof(Purpose));
        BudgetRange = data.BudgetRange;
        DownPayment = data.DownPayment;
        Timeframe = Guard.OneOfOrNull(data.Timeframe, Catalogs.LeadTimeframes, nameof(Timeframe));
        PaymentMethod = Guard.OneOfOrNull(data.PaymentMethod, Catalogs.PaymentMethods, nameof(PaymentMethod));
        Notes = data.Notes;

        if (BrokerId != previousBrokerId)
            AssignedAt = BrokerId is null ? null : now ?? AssignedAt;
        // Encaminhado à mão: a oferta da roleta perde o sentido.
        if (BrokerId is not null) ClearOffer();
    }
}
