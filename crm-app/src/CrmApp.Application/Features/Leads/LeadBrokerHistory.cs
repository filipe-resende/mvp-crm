using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.Leads;

/// <summary>Como a passagem do corretor pelo lead começou.</summary>
public static class LeadPassageKinds
{
    /// <summary>A roleta ofereceu o lead (ele ainda não era do corretor).</summary>
    public const string Offer = "oferta";
    /// <summary>O lead foi do corretor (aceitou a oferta, puxou da fila, foi encaminhado ou importado para ele).</summary>
    public const string Service = "atendimento";
}

/// <summary>Como a passagem terminou.</summary>
public static class LeadPassageOutcomes
{
    /// <summary>Oferta aberta agora, esperando o corretor iniciar o atendimento.</summary>
    public const string Waiting = "aguardando";
    /// <summary>Iniciou o atendimento da oferta (a passagem seguinte é o atendimento dele).</summary>
    public const string Accepted = "aceitou";
    /// <summary>Oferta recusada ou vencida sem início do atendimento.</summary>
    public const string OfferEnded = "nao-aceitou";
    /// <summary>O lead está com ele agora.</summary>
    public const string Current = "atual";
    /// <summary>O lead voltou para a fila (sem agendamento no prazo, devolução ou encaminhamento para uma equipe).</summary>
    public const string ReturnedToPool = "voltou-fila";
    /// <summary>O lead passou direto para outro corretor.</summary>
    public const string PassedOn = "passou-adiante";
}

/// <summary>
/// Etapa a que o lead chegou com o corretor (agendou, visitou, vendeu...) e quem moveu (<c>By</c> null = o sistema).
/// </summary>
public sealed record LeadPassageStepDto(string StageId, DateTimeOffset At, string? By);

/// <summary>
/// Passagem por um corretor. <c>StartedBy</c>/<c>EndedBy</c>: quem fez a alteração que começou/terminou a passagem
/// (null = o sistema: roleta, prazo vencido, importação).
/// </summary>
public sealed record LeadBrokerPassageDto(string BrokerId, string BrokerName, string Kind, DateTimeOffset StartedAt,
    DateTimeOffset? EndedAt, string Outcome, IReadOnlyList<LeadPassageStepDto> Steps, string? StartedBy = null,
    string? EndedBy = null);

/// <summary>
/// Histórico de passagem do lead pelos corretores, do mais antigo para o mais novo: a quem a roleta ofereceu, quem
/// aceitou, até onde cada um levou o lead (agendou, visitou, vendeu) e se ele voltou para a fila ou passou adiante.
/// Só o gerente (leads da equipe dele) e o gerente regional (todas as equipes) veem.
/// </summary>
public sealed record GetLeadBrokerHistoryQuery(string LeadId) : IQuery<IReadOnlyList<LeadBrokerPassageDto>>;

internal sealed class GetLeadBrokerHistoryQueryHandler(IReadDbContext db, ICurrentAccess currentAccess)
    : IQueryHandler<GetLeadBrokerHistoryQuery, IReadOnlyList<LeadBrokerPassageDto>>
{
    public async Task<IReadOnlyList<LeadBrokerPassageDto>> Handle(GetLeadBrokerHistoryQuery q,
        CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        if (!Catalogs.BrokerHistoryRoles.Contains(access.Role))
            throw new ForbiddenException("O histórico de corretores é exclusivo do gerente e do gerente regional.");
        var lead = await db.Query<Lead>().VisibleTo(access).FirstOrDefaultAsync(l => l.Id == q.LeadId, cancellationToken)
                   ?? throw new NotFoundException(nameof(Lead), q.LeadId);

        var events = await db.Query<LeadEvent>().Where(e => e.LeadId == lead.Id).ToListAsync(cancellationToken);
        var brokerIds = events.Where(e => e.BrokerId != null).Select(e => e.BrokerId!).Distinct().ToList();
        var names = await db.Query<Broker>().Where(b => brokerIds.Contains(b.Id))
            .ToDictionaryAsync(b => b.Id, b => b.Name, cancellationToken);

        return LeadBrokerHistory.Build(events, lead, id => names.GetValueOrDefault(id, id));
    }
}

/// <summary>Monta as passagens a partir dos eventos do lead (e do estado atual, para as passagens ainda abertas).</summary>
internal static class LeadBrokerHistory
{
    private sealed class Passage(string brokerId, string kind, DateTimeOffset startedAt, string? startedBy)
    {
        public string BrokerId { get; } = brokerId;
        public string Kind { get; } = kind;
        public DateTimeOffset StartedAt { get; } = startedAt;
        public string? StartedBy { get; } = startedBy;
        public DateTimeOffset? EndedAt { get; set; }
        public string? EndedBy { get; set; }
        public string? Outcome { get; set; }
        public List<LeadPassageStepDto> Steps { get; } = [];
    }

    /// <summary>No mesmo instante: saídas antes das entradas, e a entrada antes da mudança de etapa que veio com ela.</summary>
    private static int Order(string kind) => kind switch
    {
        LeadEvent.Entered => 0,
        LeadEvent.OfferEnded or LeadEvent.Left => 1,
        LeadEvent.Received => 2,
        LeadEvent.Offered => 3,
        _ => 4,
    };

    public static IReadOnlyList<LeadBrokerPassageDto> Build(IEnumerable<LeadEvent> events, Lead lead,
        Func<string, string> nameOf)
    {
        var passages = new List<Passage>();
        Passage? open = null;

        string? actor = null;
        void Close(DateTimeOffset at, string outcome)
        {
            if (open is null) return;
            open.EndedAt = at;
            open.EndedBy = actor;
            open.Outcome = outcome;
            open = null;
        }

        foreach (var e in events.OrderBy(e => e.At).ThenBy(e => Order(e.Kind)))
        {
            actor = e.ActorName;
            switch (e.Kind)
            {
                case LeadEvent.Offered when e.BrokerId is not null:
                    // Eventos antigos (antes da "oferta-encerrada"): a nova oferta encerra a anterior.
                    Close(e.At, open?.Kind == LeadPassageKinds.Offer ? LeadPassageOutcomes.OfferEnded : LeadPassageOutcomes.ReturnedToPool);
                    passages.Add(open = new Passage(e.BrokerId, LeadPassageKinds.Offer, e.At, actor));
                    break;

                case LeadEvent.OfferEnded when open is { Kind: LeadPassageKinds.Offer } && open.BrokerId == e.BrokerId:
                    Close(e.At, LeadPassageOutcomes.OfferEnded);
                    break;

                case LeadEvent.Received when e.BrokerId is not null:
                    if (open is { Kind: LeadPassageKinds.Service } && open.BrokerId == e.BrokerId) break;
                    if (open is { Kind: LeadPassageKinds.Offer })
                        Close(e.At, open.BrokerId == e.BrokerId ? LeadPassageOutcomes.Accepted : LeadPassageOutcomes.OfferEnded);
                    else
                        Close(e.At, LeadPassageOutcomes.PassedOn);
                    // Saiu de um corretor e entrou em outro no mesmo salvamento: passou adiante, não voltou para a fila.
                    if (passages.LastOrDefault() is { Kind: LeadPassageKinds.Service, Outcome: LeadPassageOutcomes.ReturnedToPool } previous &&
                        previous.EndedAt == e.At)
                        previous.Outcome = LeadPassageOutcomes.PassedOn;
                    passages.Add(open = new Passage(e.BrokerId, LeadPassageKinds.Service, e.At, actor));
                    break;

                case LeadEvent.Left when open is { Kind: LeadPassageKinds.Service } && open.BrokerId == e.BrokerId:
                    Close(e.At, LeadPassageOutcomes.ReturnedToPool);
                    break;

                case LeadEvent.StageChanged when open is { Kind: LeadPassageKinds.Service }:
                    if (e.BrokerId == open.BrokerId) open.Steps.Add(new LeadPassageStepDto(e.ToStageId, e.At, actor));
                    // Eventos antigos (antes da "saida"): o lead voltou para a fila sem corretor.
                    else if (e.BrokerId is null) Close(e.At, LeadPassageOutcomes.ReturnedToPool);
                    break;
            }
        }

        // Passagem ainda aberta pelos eventos: o estado atual do lead diz se continua (o fim deduzido é do sistema).
        actor = null;
        if (open is { Kind: LeadPassageKinds.Offer })
        {
            if (lead.OfferedToBrokerId == open.BrokerId) open.Outcome = LeadPassageOutcomes.Waiting;
            else Close(lead.ReturnedToPoolAt ?? open.StartedAt, LeadPassageOutcomes.OfferEnded);
        }
        else if (open is not null)
        {
            if (lead.BrokerId == open.BrokerId) open.Outcome = LeadPassageOutcomes.Current;
            else Close(lead.ReturnedToPoolAt ?? open.StartedAt, LeadPassageOutcomes.ReturnedToPool);
        }

        return passages.Select(p => new LeadBrokerPassageDto(p.BrokerId, nameOf(p.BrokerId), p.Kind, p.StartedAt,
            p.EndedAt, p.Outcome!, p.Steps, p.StartedBy, p.EndedBy)).ToList();
    }
}
