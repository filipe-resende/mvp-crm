using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Abstractions.Services;
using CrmApp.Application.Common;
using CrmApp.Application.Features.Leads;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.LeadDistribution;

// Distribuição automática (executada pelo serviço em segundo plano a cada ciclo):
//  1. Leads com corretor sem agendamento em 6 dias corridos voltam para a fila (sem corretor, em Encaminhar).
//  2. Leads da fila que entraram hoje (criados ou devolvidos hoje), de Meta ADS / Lead MVP / Site, recebem o próximo
//     corretor da Roleta do Dia da equipe do lead, se ela estiver ativa e com corretores; sem ela, o da Roleta Geral
//     (montada pela diretoria, com corretores de qualquer equipe). Os de dias anteriores ficam para o gerente.

/// <summary>
/// Devolve à fila os leads que estão com um corretor há mais de <paramref name="Deadline"/> sem agendamento.
/// Só agendamento segura o lead: um compromisso da Agenda (não cancelado) criado depois que o corretor recebeu o lead.
/// Mudar de etapa não conta. Vale para as etapas antes da visita (<see cref="LeadDistributionRules.BeforeVisitStages"/>);
/// nas seguintes o atendimento já passou do agendamento. O lead devolvido volta para Encaminhar, sem corretor.
/// </summary>
public sealed record ReturnStaleLeadsCommand(TimeSpan Deadline) : ICommand<int>;

internal sealed class ReturnStaleLeadsCommandHandler(IUnitOfWork unitOfWork, IReadDbContext db, TimeProvider clock)
    : ICommandHandler<ReturnStaleLeadsCommand, int>
{
    public async Task<int> Handle(ReturnStaleLeadsCommand command, CancellationToken cancellationToken)
    {
        var now = clock.GetLocalNow().ToOffset(Appointment.BusinessOffset);
        var limit = now - command.Deadline;
        var stages = LeadDistributionRules.BeforeVisitStages.ToList();

        var stale = await unitOfWork.Repository<Lead>().ListAsync(
            l => stages.Contains(l.StageId) && l.BrokerId != null && l.AssignedAt != null && l.AssignedAt <= limit,
            cancellationToken);
        if (stale.Count == 0) return 0;

        var staleIds = stale.Select(l => l.Id).ToList();
        var appointments = await db.Query<Appointment>()
            .Where(a => staleIds.Contains(a.LeadId) && a.Status != "cancelada")
            .Select(a => new { a.LeadId, a.CreatedAt })
            .ToListAsync(cancellationToken);
        var brokerNames = await db.Query<Broker>().ToDictionaryAsync(b => b.Id, b => b.Name, cancellationToken);
        var days = (int)command.Deadline.TotalDays;

        var returned = 0;
        foreach (var lead in stale)
        {
            if (appointments.Any(a => a.LeadId == lead.Id && a.CreatedAt >= lead.AssignedAt)) continue;
            var brokerName = lead.BrokerId is { } id ? brokerNames.GetValueOrDefault(id, id) : "corretor";
            var fromStage = lead.StageId;
            lead.ReturnToPool(now,
                $"Devolvido à fila em {now:dd/MM/yyyy HH:mm}: {brokerName} não agendou com o lead em {days} dias.");
            await LeadCounters.MoveAsync(unitOfWork, fromStage, lead.StageId, lead.OriginId, lead.OriginId,
                cancellationToken);
            returned++;
        }

        if (returned > 0) await unitOfWork.SaveChangesAsync(cancellationToken);
        return returned;
    }
}

/// <summary>
/// Distribui os leads da fila que entraram hoje (horário de Brasília): pela Roleta do Dia da equipe do lead e, quando a
/// equipe não tem roleta em funcionamento (ou o lead não tem equipe), pela Roleta Geral. Pela Roleta Geral o lead passa
/// para a equipe do corretor que o recebe. Um lead devolvido não volta para o mesmo corretor quando há outro na roleta.
/// <para>A roleta só <b>oferece</b> o lead: ele passa a ser do corretor quando este inicia o atendimento. Só recebe
/// oferta quem está livre (sem oferta aberta nem lead recebido aguardando o primeiro atendimento). Se ninguém estiver livre, o lead espera na fila e a próxima
/// rodada (a cada minuto) tenta de novo.</para>
/// </summary>
public sealed record DistributePoolLeadsCommand : ICommand<int>;

internal sealed class DistributePoolLeadsCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock)
    : ICommandHandler<DistributePoolLeadsCommand, int>
{
    public async Task<int> Handle(DistributePoolLeadsCommand command, CancellationToken cancellationToken)
    {
        var now = clock.GetLocalNow().ToOffset(Appointment.BusinessOffset);
        var today = DateOnly.FromDateTime(now.DateTime);
        var days = (await unitOfWork.Repository<RouletteDay>().ListAsync(d => d.Date == today, cancellationToken))
            .Where(d => d.IsRunning)
            .ToList();
        if (days.Count == 0) return 0;
        var teamDays = days.Where(d => d.ManagerId != null).ToDictionary(d => d.ManagerId!);
        var generalDay = days.FirstOrDefault(d => d.ManagerId == null);

        var startOfDay = new DateTimeOffset(today.ToDateTime(TimeOnly.MinValue), Appointment.BusinessOffset);
        var origins = Catalogs.RouletteOriginIds.ToList();
        var teams = teamDays.Keys.ToList();
        var hasGeneral = generalDay is not null;
        var leads = await unitOfWork.Repository<Lead>().ListAsync(
            l => l.StageId == Catalogs.PoolStageId && l.BrokerId == null && l.OfferedToBrokerId == null &&
                 origins.Contains(l.OriginId) && (hasGeneral || teams.Contains(l.ManagerId!)) &&
                 (l.ReturnedToPoolAt != null ? l.ReturnedToPoolAt >= startOfDay : l.CreatedAt >= startOfDay),
            cancellationToken);
        if (leads.Count == 0) return 0;

        // Corretores ocupados: já têm lead recebido esperando o primeiro atendimento.
        var busy = await LeadDistributionRules.BusyBrokersAsync(unitOfWork, cancellationToken);

        // Ordem de chegada na fila: criação ou devolução.
        var assigned = 0;
        foreach (var lead in leads.OrderBy(l => l.ReturnedToPoolAt ?? l.CreatedAt))
        {
            var day = lead.ManagerId is { } team && teamDays.TryGetValue(team, out var teamDay) ? teamDay : generalDay;
            if (day is null) continue;
            // O lead devolvido não volta para quem o devolveu, salvo se esse for o único corretor da roleta.
            var brokerId = day.TakeNextAvailable(now, b => !busy.Contains(b) && b != lead.ReturnedFromBrokerId)
                           ?? (day.BrokerIds.Count == 1
                               ? day.TakeNextAvailable(now, b => !busy.Contains(b))
                               : null);
            if (brokerId is null) continue; // todos ocupados: espera na fila
            // Oferta: o lead só passa a ser do corretor quando ele iniciar o atendimento.
            lead.Offer(brokerId, now);
            busy.Add(brokerId);
            assigned++;
        }

        if (assigned > 0) await unitOfWork.SaveChangesAsync(cancellationToken);
        return assigned;
    }
}

internal static class LeadDistributionRules
{
    /// <summary>Etapas antes da visita, em que o lead volta para a fila se o corretor não agendar no prazo.</summary>
    public static readonly string[] BeforeVisitStages =
        [Catalogs.PoolStageId, "tentativa-contato", "conversa-iniciada", "retorno", "follow-up", "agendar"];

    /// <summary>
    /// Corretores ocupados: com oferta aberta da roleta (ainda sem iniciar o atendimento) ou com lead encaminhado à mão
    /// ainda em Encaminhar ("Lead Recebido"). Só voltam a receber oferta depois de iniciar, recusar ou deixar a oferta
    /// vencer.
    /// </summary>
    /// <summary>Leads pendentes em "Lead Recebido" a partir dos quais o corretor não recebe mais da roleta.</summary>
    public const int MaxPendingReceived = 10;

    /// <summary>
    /// Corretores que a roleta pula: com oferta aberta (uma por vez) ou com <see cref="MaxPendingReceived"/> leads ou
    /// mais pendentes em "Lead Recebido" (encaminhados a ele e ainda não iniciados + sem corretor oferecidos por último
    /// a ele). Voltam a receber quando puxam (iniciam) esses leads.
    /// </summary>
    public static async Task<HashSet<string>> BusyBrokersAsync(IUnitOfWork uow, CancellationToken ct)
    {
        var leads = await uow.Repository<Lead>().ListAsync(
            l => l.OfferedToBrokerId != null || l.StageId == Catalogs.PoolStageId, ct);
        var busy = leads.Where(l => l.OfferedToBrokerId != null).Select(l => l.OfferedToBrokerId!).ToHashSet();

        var unassigned = leads.Where(l => l.BrokerId == null && l.StageId == Catalogs.PoolStageId)
            .Select(l => l.Id).ToList();
        var offered = unassigned.Count == 0
            ? []
            : await uow.Repository<LeadEvent>().ListAsync(
                e => e.Kind == LeadEvent.Offered && e.BrokerId != null && unassigned.Contains(e.LeadId), ct);
        // O lead fica só no histórico do último corretor a quem foi oferecido.
        var pending = offered.GroupBy(e => e.LeadId)
            .Select(g => g.MaxBy(e => e.At)!)
            .Select(e => (BrokerId: e.BrokerId!, e.LeadId))
            .Concat(leads.Where(l => l.BrokerId != null && l.StageId == Catalogs.PoolStageId)
                .Select(l => (BrokerId: l.BrokerId!, LeadId: l.Id)))
            .Distinct()
            .GroupBy(p => p.BrokerId);
        foreach (var broker in pending)
            if (broker.Count() >= MaxPendingReceived) busy.Add(broker.Key);
        return busy;
    }

    /// <summary>Equipe (id da conta do gerente) de cada corretor: a do gerente dele ou a própria, se for gerente.</summary>
    public static async Task<Dictionary<string, string?>> BrokerTeamsAsync(IUnitOfWork uow,
        IEnumerable<string> brokerIds, CancellationToken ct)
    {
        var ids = brokerIds.Distinct().ToList();
        var accounts = await uow.Repository<Account>().ListAsync(a => a.BrokerId != null && ids.Contains(a.BrokerId), ct);
        return accounts.GroupBy(a => a.BrokerId!)
            .ToDictionary(g => g.Key, g => g.Select(a => a.Role == Catalogs.ManagerRole ? a.Id : a.ManagerId).FirstOrDefault());
    }
}

/// <summary>
/// Executa uma tarefa da Roleta do Dia pedida na tela (fila em segundo plano, <c>RouletteJobWorker</c>); a permissão já
/// foi checada no pedido (<see cref="RequestRouletteJobCommand"/>).
/// Entrega os leads de Encaminhar ainda sem corretor (origens da roleta, do escopo da roleta) aos corretores livres
/// da roleta atual, do mais antigo para o mais novo. <c>redistribuir</c> faz o mesmo depois de a roleta mudar (ex.:
/// corretor incluído depois do início); leads já entregues a um corretor não mudam de dono. Só recebe quem está livre
/// (ver <see cref="LeadDistributionRules.BusyBrokersAsync"/>); o restante fica na fila.
/// </summary>
public sealed record RunRouletteJobCommand(string DayId, string Kind) : ICommand<RouletteJobResult>;

internal sealed class RunRouletteJobCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock)
    : ICommandHandler<RunRouletteJobCommand, RouletteJobResult>
{
    public async Task<RouletteJobResult> Handle(RunRouletteJobCommand c, CancellationToken cancellationToken)
    {
        var day = await unitOfWork.GetRequiredAsync<RouletteDay>(c.DayId, cancellationToken);
        var now = clock.GetLocalNow().ToOffset(Appointment.BusinessOffset);
        var today = DateOnly.FromDateTime(now.DateTime);
        RouletteJobRules.EnsureCanRun(day, today);

        // Roleta da equipe: leads da equipe. Roleta Geral: leads sem equipe ou de equipes sem roleta própria hoje.
        var teamsWithRoulette = day.ManagerId is not null
            ? []
            : (await unitOfWork.Repository<RouletteDay>().ListAsync(d => d.Date == today && d.ManagerId != null,
                cancellationToken)).Where(d => d.IsRunning).Select(d => d.ManagerId!).ToHashSet();
        bool InScope(Lead l) => day.ManagerId is { } team ? l.ManagerId == team : !teamsWithRoulette.Contains(l.ManagerId ?? "");

        var origins = Catalogs.RouletteOriginIds.ToList();
        var leads = (await unitOfWork.Repository<Lead>().ListAsync(
                l => l.StageId == Catalogs.PoolStageId && l.BrokerId == null && l.OfferedToBrokerId == null &&
                     origins.Contains(l.OriginId),
                cancellationToken))
            .Where(InScope).OrderBy(l => l.ReturnedToPoolAt ?? l.CreatedAt).ToList();

        var busy = await LeadDistributionRules.BusyBrokersAsync(unitOfWork, cancellationToken);

        var assigned = 0;
        foreach (var lead in leads)
        {
            var brokerId = day.TakeNextAvailable(now, b => !busy.Contains(b) && b != lead.ReturnedFromBrokerId)
                           ?? (day.BrokerIds.Count == 1 ? day.TakeNextAvailable(now, b => !busy.Contains(b)) : null);
            if (brokerId is null)
            {
                // Lead devolvido pelo único corretor livre: tenta o próximo lead; sem ninguém livre, para.
                if (day.BrokerIds.All(busy.Contains)) break;
                continue;
            }
            busy.Add(brokerId);
            lead.Offer(brokerId, now);
            assigned++;
        }

        if (assigned > 0) await unitOfWork.SaveChangesAsync(cancellationToken);
        return new RouletteJobResult(assigned, leads.Count - assigned);
    }
}

/// <summary>Pede uma tarefa da roleta ("distribuir" ou "redistribuir"); devolve na hora o acompanhamento.</summary>
public sealed record RequestRouletteJobCommand(string DayId, string Kind) : ICommand<RouletteJobDto>;

internal sealed class RequestRouletteJobCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock,
    ICurrentAccess currentAccess, IRouletteJobQueue queue) : ICommandHandler<RequestRouletteJobCommand, RouletteJobDto>
{
    public async Task<RouletteJobDto> Handle(RequestRouletteJobCommand c, CancellationToken cancellationToken)
    {
        if (c.Kind is not (RouletteJobKinds.Distribute or RouletteJobKinds.Redistribute))
            throw new DomainException("Tarefa da roleta inválida: use \"distribuir\" ou \"redistribuir\".");
        var access = await currentAccess.GetAsync(cancellationToken);
        access.EnsureManagement();
        var day = await unitOfWork.GetRequiredAsync<RouletteDay>(c.DayId, cancellationToken);
        access.EnsureTeam(day.ManagerId);
        var today = DateOnly.FromDateTime(clock.GetLocalNow().ToOffset(Appointment.BusinessOffset).DateTime);
        RouletteJobRules.EnsureCanRun(day, today);
        return queue.Enqueue(c.DayId, c.Kind, day.ManagerId).ToDto();
    }
}

/// <summary>Acompanhamento de uma tarefa da roleta (a tela consulta até concluir).</summary>
public sealed record GetRouletteJobQuery(string Id) : IQuery<RouletteJobDto>;

internal sealed class GetRouletteJobQueryHandler(ICurrentAccess currentAccess, IRouletteJobQueue queue)
    : IQueryHandler<GetRouletteJobQuery, RouletteJobDto>
{
    public async Task<RouletteJobDto> Handle(GetRouletteJobQuery q, CancellationToken cancellationToken)
    {
        var job = queue.Get(q.Id) ?? throw new NotFoundException("RouletteJob", q.Id);
        (await currentAccess.GetAsync(cancellationToken)).EnsureTeam(job.ManagerId);
        return job.ToDto();
    }
}

internal static class RouletteJobRules
{
    public static void EnsureCanRun(RouletteDay day, DateOnly today)
    {
        if (day.Date != today) throw new DomainException("Só a roleta de hoje distribui leads.");
        if (!day.IsRunning) throw new DomainException("Ative a roleta e inclua ao menos um corretor antes de distribuir.");
    }
}

public sealed record RouletteJobDto(string Id, string Kind, string Status, string DayId, DateTimeOffset RequestedAt,
    int? Distributed, int? Waiting, string? Message);

internal static class RouletteJobMapping
{
    public static RouletteJobDto ToDto(this RouletteJob j) => new(j.Id, j.Kind, j.Status, j.DayId, j.RequestedAt,
        j.Result?.Distributed, j.Result?.Waiting, j.Message);
}

/// <summary>
/// Ofertas da roleta vencidas (sem "Iniciar atendimento" em <see cref="Lead.OfferTimeout"/>): o lead volta à fila e a
/// roleta o oferece ao próximo corretor livre no mesmo ciclo.
/// </summary>
public sealed record ExpireLeadOffersCommand : ICommand<int>;

internal sealed class ExpireLeadOffersCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock)
    : ICommandHandler<ExpireLeadOffersCommand, int>
{
    public async Task<int> Handle(ExpireLeadOffersCommand command, CancellationToken cancellationToken)
    {
        var now = clock.GetLocalNow();
        var limit = now - Lead.OfferTimeout;
        var expired = await unitOfWork.Repository<Lead>().ListAsync(
            l => l.OfferedToBrokerId != null && l.OfferedAt <= limit, cancellationToken);
        foreach (var lead in expired) lead.EndOffer(now);
        if (expired.Count > 0) await unitOfWork.SaveChangesAsync(cancellationToken);
        return expired.Count;
    }
}
