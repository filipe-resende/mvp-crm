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

/// <summary>Filtros opcionais: equipe (<c>ManagerId</c>) e corretor do lead.</summary>
public sealed record GetDashboardDailyQuery(DateOnly? From, DateOnly? To, string? ManagerId = null, string? BrokerId = null)
    : IQuery<IReadOnlyList<DashboardDailyDto>>;

public sealed record GetBrokerDailyQuery(DateOnly? From, DateOnly? To, string? BrokerId) : IQuery<IReadOnlyList<BrokerDailyDto>>;

public sealed record GetBrokerStatsQuery : IQuery<IReadOnlyList<BrokerStatsDto>>;

/// <summary>
/// Dashboard calculado dos leads e dos eventos reais (<see cref="LeadEvent"/>), sempre no dia de Brasília. Os números são
/// abertos: qualquer conta ativa vê todas as equipes e todos os corretores (competitividade), filtrando por equipe e
/// corretor. A consulta do acesso só garante que o login está ligado a uma conta ativa.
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
        await currentAccess.GetAsync(cancellationToken);
        var leads = db.Query<Lead>();
        if (!string.IsNullOrWhiteSpace(query.ManagerId)) leads = leads.Where(l => l.ManagerId == query.ManagerId);
        if (!string.IsNullOrWhiteSpace(query.BrokerId)) leads = leads.Where(l => l.BrokerId == query.BrokerId);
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
        await currentAccess.GetAsync(cancellationToken);
        // Leads oferecidos pela roleta contam para o corretor da oferta mesmo antes de ele iniciar o atendimento.
        var events = db.Query<LeadEvent>().Where(e => e.BrokerId != null);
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
        await currentAccess.GetAsync(cancellationToken);
        var leads = await db.Query<Lead>().Where(l => l.BrokerId != null)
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
