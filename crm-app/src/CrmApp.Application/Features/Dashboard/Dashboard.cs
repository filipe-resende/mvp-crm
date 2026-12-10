using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.Dashboard;

/// <summary>Consolidado diário da equipe. <c>stagePassages</c> e <c>originLeads</c> saem como mapas chave → quantidade.</summary>
public sealed record DashboardDailyDto(string Id, DateOnly Date, int LeadsReceived, int HotLeads,
    IReadOnlyDictionary<string, int> StagePassages, IReadOnlyDictionary<string, int> OriginLeads);

public sealed record BrokerDailyDto(string Id, DateOnly Date, string BrokerId, int LeadsReceived,
    IReadOnlyDictionary<string, int> StagePassages);

public sealed record BrokerStatsDto(string Id, int ActiveLeads, int HotLeads, int Closings);

public sealed record GetDashboardDailyQuery(DateOnly? From, DateOnly? To) : IQuery<IReadOnlyList<DashboardDailyDto>>;

public sealed record GetBrokerDailyQuery(DateOnly? From, DateOnly? To, string? BrokerId) : IQuery<IReadOnlyList<BrokerDailyDto>>;

public sealed record GetBrokerStatsQuery : IQuery<IReadOnlyList<BrokerStatsDto>>;

/// <summary>
/// Dashboard calculado dos leads e dos eventos reais (<see cref="LeadEvent"/>), sempre no dia de Brasília e só com os
/// leads que quem pede pode ver (todas as equipes, a equipe ou o corretor).
/// </summary>
internal sealed class DashboardQueryHandlers(IReadDbContext db, ICurrentAccess currentAccess) :
    IQueryHandler<GetDashboardDailyQuery, IReadOnlyList<DashboardDailyDto>>,
    IQueryHandler<GetBrokerDailyQuery, IReadOnlyList<BrokerDailyDto>>,
    IQueryHandler<GetBrokerStatsQuery, IReadOnlyList<BrokerStatsDto>>
{
    /// <summary>Etapas que encerram o atendimento (não contam como lead ativo).</summary>
    private static readonly string[] ClosedStages = ["venda-concluida", "lead-perdido"];
    private const string SaleStage = "venda-concluida";

    private static DateOnly Day(DateTimeOffset at) => DateOnly.FromDateTime(at.ToOffset(Appointment.BusinessOffset).DateTime);

    private static bool InRange(DateOnly day, DateOnly? from, DateOnly? to) =>
        (from is null || day >= from) && (to is null || day <= to);

    private static Dictionary<string, int> CountBy<T>(IEnumerable<T> items, Func<T, string> key) =>
        items.GroupBy(key).ToDictionary(g => g.Key, g => g.Count());

    public async Task<IReadOnlyList<DashboardDailyDto>> Handle(GetDashboardDailyQuery query, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var leads = db.Query<Lead>().VisibleTo(access);
        var created = (await leads.Select(l => new { l.CreatedAt, l.Temperature, l.OriginId }).ToListAsync(cancellationToken))
            .Select(l => (Day: Day(l.CreatedAt), l.Temperature, l.OriginId))
            .Where(l => InRange(l.Day, query.From, query.To))
            .ToList();
        // Passagens por etapa: entrada no CRM e cada mudança de etapa.
        var passages = (await db.Query<LeadEvent>()
                .Where(e => (e.Kind == LeadEvent.Entered || e.Kind == LeadEvent.StageChanged) &&
                            leads.Any(l => l.Id == e.LeadId))
                .Select(e => new { e.At, e.ToStageId }).ToListAsync(cancellationToken))
            .Select(e => (Day: Day(e.At), e.ToStageId))
            .Where(e => InRange(e.Day, query.From, query.To))
            .ToList();

        return created.Select(l => l.Day).Concat(passages.Select(p => p.Day)).Distinct().Order()
            .Select(day =>
            {
                var ofDay = created.Where(l => l.Day == day).ToList();
                return new DashboardDailyDto(day.ToString("yyyy-MM-dd"), day, ofDay.Count,
                    ofDay.Count(l => l.Temperature == "quente"),
                    CountBy(passages.Where(p => p.Day == day), p => p.ToStageId),
                    CountBy(ofDay, l => l.OriginId));
            }).ToList();
    }

    public async Task<IReadOnlyList<BrokerDailyDto>> Handle(GetBrokerDailyQuery query, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var leads = db.Query<Lead>().VisibleTo(access);
        // Leads oferecidos pela roleta contam para o corretor mesmo sem estarem com ele (o lead ainda não é visível
        // para ele): por isso, para o corretor, os eventos dele valem mesmo fora dos leads visíveis.
        var events = db.Query<LeadEvent>().Where(e => e.BrokerId != null &&
            (leads.Any(l => l.Id == e.LeadId) || (access.IsBroker && e.BrokerId == access.BrokerId)));
        // Corretor: só os eventos dele.
        if (access.IsBroker) events = events.Where(e => e.BrokerId == access.BrokerId);
        if (query.BrokerId is not null) events = events.Where(e => e.BrokerId == query.BrokerId);
        var rows = (await events.Select(e => new { e.LeadId, e.At, e.Kind, e.ToStageId, e.BrokerId })
                .ToListAsync(cancellationToken))
            .Select(e => (e.LeadId, Day: Day(e.At), e.Kind, e.ToStageId, BrokerId: e.BrokerId!))
            .Where(e => InRange(e.Day, query.From, query.To));

        return rows.GroupBy(e => (e.Day, e.BrokerId))
            .OrderBy(g => g.Key.Day).ThenBy(g => g.Key.BrokerId)
            .Select(g => new BrokerDailyDto($"{g.Key.Day:yyyy-MM-dd}_{g.Key.BrokerId}", g.Key.Day, g.Key.BrokerId,
                // Recebido = oferecido pela roleta ou passado a ele (oferta aceita conta uma vez só).
                g.Where(e => e.Kind is LeadEvent.Received or LeadEvent.Offered).Select(e => e.LeadId).Distinct().Count(),
                CountBy(g.Where(e => e.Kind is LeadEvent.Entered or LeadEvent.StageChanged), e => e.ToStageId)))
            .ToList();
    }

    /// <summary>Indicadores atuais por corretor: leads ativos, quentes entre os ativos e vendas concluídas.</summary>
    public async Task<IReadOnlyList<BrokerStatsDto>> Handle(GetBrokerStatsQuery query, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var leads = await db.Query<Lead>().VisibleTo(access).Where(l => l.BrokerId != null)
            .Select(l => new { BrokerId = l.BrokerId!, l.StageId, l.Temperature }).ToListAsync(cancellationToken);
        return leads.GroupBy(l => l.BrokerId).OrderBy(g => g.Key)
            .Select(g =>
            {
                var active = g.Where(l => !ClosedStages.Contains(l.StageId)).ToList();
                return new BrokerStatsDto(g.Key, active.Count, active.Count(l => l.Temperature == "quente"),
                    g.Count(l => l.StageId == SaleStage));
            }).ToList();
    }
}
