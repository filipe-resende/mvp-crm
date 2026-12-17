using CrmApp.Domain.Common;

namespace CrmApp.Domain.Entities;

/// <summary>
/// Marco real do lead, gravado a cada salvamento (pipeline, roleta, aceite da oferta, importação): base do Dashboard e
/// dos Relatórios.
/// </summary>
public sealed class LeadEvent : Entity
{
    /// <summary>Lead entrou no CRM (na etapa <see cref="ToStageId"/>).</summary>
    public const string Entered = "entrada";
    /// <summary>Lead mudou de etapa.</summary>
    public const string StageChanged = "etapa";
    /// <summary>Lead passou a ser de um corretor (encaminhamento ou início do atendimento da oferta).</summary>
    public const string Received = "recebido";
    /// <summary>
    /// Roleta ofereceu o lead ao corretor (<see cref="BrokerId"/>): conta como lead recebido por ele no Dashboard, mesmo
    /// que o lead só passe a ser dele quando iniciar o atendimento.
    /// </summary>
    public const string Offered = "oferecido";
    /// <summary>Oferta da roleta ao corretor (<see cref="BrokerId"/>) acabou sem aceite: recusada ou vencida.</summary>
    public const string OfferEnded = "oferta-encerrada";
    /// <summary>
    /// Lead deixou de ser do corretor (<see cref="BrokerId"/> = quem saiu): voltou para a fila ou passou para outro
    /// corretor. Com o <see cref="Received"/>, forma o histórico de passagem pelos corretores.
    /// </summary>
    public const string Left = "saida";

    public string LeadId { get; private set; } = string.Empty;
    public string Kind { get; private set; } = string.Empty;
    public string? FromStageId { get; private set; }
    public string ToStageId { get; private set; } = string.Empty;
    /// <summary>Corretor do lead depois do evento (null sem corretor).</summary>
    public string? BrokerId { get; private set; }
    public DateTimeOffset At { get; private set; }
    /// <summary>Conta de quem fez a alteração (null = o sistema: roleta, prazo vencido, importação automática).</summary>
    public string? ActorAccountId { get; private set; }
    /// <summary>Nome de quem fez a alteração, guardado no momento (continua mesmo se a conta mudar ou sair).</summary>
    public string? ActorName { get; private set; }

    private LeadEvent() { }

    public LeadEvent(string leadId, string kind, string? fromStageId, string toStageId, string? brokerId,
        DateTimeOffset at, string? actorAccountId = null, string? actorName = null) : base(NewId())
    {
        ActorAccountId = actorAccountId;
        ActorName = actorName;
        LeadId = Guard.Required(leadId, nameof(LeadId));
        Kind = Guard.OneOf(kind, [Entered, StageChanged, Received, Offered, OfferEnded, Left], nameof(Kind));
        FromStageId = fromStageId;
        ToStageId = Guard.Required(toStageId, nameof(ToStageId));
        BrokerId = brokerId;
        At = at;
    }
}
