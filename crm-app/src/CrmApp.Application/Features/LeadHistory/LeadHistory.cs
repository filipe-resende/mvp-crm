using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.LeadHistory;

public sealed record LeadHistoryDto(
    string Id, string Name, string Phone, string? BrokerId, string OriginId, string Temperature, string Awareness,
    string StageId, DateTimeOffset CreatedAt, DateTimeOffset? FirstContactAt, DateTimeOffset? LastContactAt,
    DateTimeOffset? ScheduledAt, DateTimeOffset? VisitScheduledFor, DateTimeOffset? VisitedAt,
    DateTimeOffset? NegotiationAt, DateTimeOffset? ClosedAt, decimal? SaleValue, string? Region, bool Redistributed);

/// <summary>
/// Histórico dos leads calculado dos leads reais e dos eventos deles (mudanças de etapa, corretor) e da agenda. Filtros
/// opcionais por corretor, origem, etapa atual e data de entrada.
/// </summary>
public sealed record GetLeadHistoryQuery(string? BrokerId, string? OriginId, string? StageId,
    DateTimeOffset? CreatedFrom, DateTimeOffset? CreatedTo) : IQuery<IReadOnlyList<LeadHistoryDto>>;

internal sealed class GetLeadHistoryQueryHandler(IReadDbContext db, ICurrentAccess currentAccess)
    : IQueryHandler<GetLeadHistoryQuery, IReadOnlyList<LeadHistoryDto>>
{
    private const string PoolStage = "encaminhar";
    private static readonly string[] ScheduledStages = ["visita-agendada"];
    private static readonly string[] VisitedStages = ["visita-realizada"];
    private static readonly string[] NegotiationStages = ["proposta-apresentada", "negociacao-pasta", "reserva"];
    private const string SaleStage = "venda-concluida";

    public async Task<IReadOnlyList<LeadHistoryDto>> Handle(GetLeadHistoryQuery q, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        // Corretor: os leads que estão com ele e os que a roleta ofereceu a ele (contam como recebidos).
        var leads = access.IsBroker
            ? db.Query<Lead>().Where(l => l.BrokerId == access.BrokerId ||
                                          (l.BrokerId == null && l.OfferedToBrokerId == access.BrokerId))
            : db.Query<Lead>().VisibleTo(access);
        if (q.BrokerId is not null)
            leads = leads.Where(l => l.BrokerId == q.BrokerId || (l.BrokerId == null && l.OfferedToBrokerId == q.BrokerId));
        if (q.OriginId is not null) leads = leads.Where(l => l.OriginId == q.OriginId);
        if (q.StageId is not null) leads = leads.Where(l => l.StageId == q.StageId);
        if (q.CreatedFrom is { } from) leads = leads.Where(l => l.CreatedAt >= from);
        if (q.CreatedTo is { } to) leads = leads.Where(l => l.CreatedAt <= to);

        var rows = await leads.OrderBy(l => l.CreatedAt).ToListAsync(cancellationToken);
        var stageEvents = (await db.Query<LeadEvent>()
                .Where(e => e.Kind == LeadEvent.StageChanged && leads.Any(l => l.Id == e.LeadId))
                .Select(e => new { e.LeadId, e.FromStageId, e.ToStageId, e.At }).ToListAsync(cancellationToken))
            .ToLookup(e => e.LeadId);
        var receivedCount = (await db.Query<LeadEvent>()
                .Where(e => e.Kind == LeadEvent.Received && leads.Any(l => l.Id == e.LeadId))
                .GroupBy(e => e.LeadId).Select(g => new { g.Key, Count = g.Count() }).ToListAsync(cancellationToken))
            .ToDictionary(g => g.Key, g => g.Count);
        var visits = (await db.Query<Appointment>()
                .Where(a => leads.Any(l => l.Id == a.LeadId))
                .Select(a => new { a.LeadId, a.CreatedAt, a.ScheduledAt }).ToListAsync(cancellationToken))
            .ToLookup(a => a.LeadId);

        return rows.Select(l =>
        {
            var moves = stageEvents[l.Id].OrderBy(e => e.At).ToList();
            DateTimeOffset? FirstInto(string[] stages) =>
                moves.FirstOrDefault(e => stages.Contains(e.ToStageId))?.At;
            var leadVisits = visits[l.Id].ToList();
            var scheduledAt = new[] { FirstInto(ScheduledStages), leadVisits.MinBy(a => a.CreatedAt)?.CreatedAt }
                .Where(d => d is not null).Min();
            return new LeadHistoryDto(
                // Sem corretor ainda: conta para quem a roleta ofereceu.
                l.Id, l.Name, l.PrimaryPhone, l.BrokerId ?? l.OfferedToBrokerId, l.OriginId, l.Temperature, l.Awareness, l.StageId,
                l.CreatedAt,
                FirstContactAt: moves.FirstOrDefault(e => e.FromStageId == PoolStage)?.At,
                LastContactAt: moves.LastOrDefault()?.At,
                ScheduledAt: scheduledAt,
                VisitScheduledFor: leadVisits.MaxBy(a => a.ScheduledAt)?.ScheduledAt,
                VisitedAt: FirstInto(VisitedStages),
                NegotiationAt: FirstInto(NegotiationStages),
                ClosedAt: FirstInto([SaleStage]),
                SaleValue: null,
                Region: l.Region,
                // Lead que trocou de corretor, voltou para a fila ou foi encaminhado.
                Redistributed: l.ReturnedFromBrokerId is not null || l.ForwardedByBrokerId is not null ||
                               receivedCount.GetValueOrDefault(l.Id) > 1);
        }).ToList();
    }
}
