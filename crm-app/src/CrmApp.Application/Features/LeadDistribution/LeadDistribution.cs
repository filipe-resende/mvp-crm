using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.LeadDistribution;

// Distribuição automática (executada pelo serviço em segundo plano a cada ciclo):
//  1. Leads encaminhados a um corretor sem ação em 12 horas voltam para a fila (sem corretor).
//  2. Leads da fila que entraram hoje (criados ou devolvidos hoje), de Meta ADS / Lead MVP / Site, recebem o próximo
//     corretor da Roleta do Dia da equipe do lead, se ela estiver ativa e com corretores. Os de dias anteriores ficam
//     para o gerente.

/// <summary>
/// Devolve à fila os leads em Encaminhar que estão com um corretor há mais de <paramref name="Deadline"/> sem ação.
/// Ação do corretor = tirar o lead de Encaminhar (mudar de etapa) ou criar um agendamento para ele depois do
/// encaminhamento. Leads sem data de encaminhamento (anteriores a esta regra) são ignorados.
/// </summary>
public sealed record ReturnStaleLeadsCommand(TimeSpan Deadline) : ICommand<int>;

internal sealed class ReturnStaleLeadsCommandHandler(IUnitOfWork unitOfWork, IReadDbContext db, TimeProvider clock)
    : ICommandHandler<ReturnStaleLeadsCommand, int>
{
    public async Task<int> Handle(ReturnStaleLeadsCommand command, CancellationToken cancellationToken)
    {
        var now = clock.GetLocalNow().ToOffset(Appointment.BusinessOffset);
        var limit = now - command.Deadline;

        var stale = await unitOfWork.Repository<Lead>().ListAsync(
            l => l.StageId == Catalogs.PoolStageId && l.BrokerId != null && l.AssignedAt != null && l.AssignedAt <= limit,
            cancellationToken);
        if (stale.Count == 0) return 0;

        // Agendamento criado depois do encaminhamento conta como ação (ex.: "Agendar lead" no cartão sem mudar a etapa).
        var staleIds = stale.Select(l => l.Id).ToList();
        var appointments = await db.Query<Appointment>()
            .Where(a => staleIds.Contains(a.LeadId))
            .Select(a => new { a.LeadId, a.CreatedAt })
            .ToListAsync(cancellationToken);
        var brokerNames = await db.Query<Broker>().ToDictionaryAsync(b => b.Id, b => b.Name, cancellationToken);

        var returned = 0;
        foreach (var lead in stale)
        {
            if (appointments.Any(a => a.LeadId == lead.Id && a.CreatedAt >= lead.AssignedAt)) continue;
            var brokerName = lead.BrokerId is { } id ? brokerNames.GetValueOrDefault(id, id) : "corretor";
            var hours = (int)command.Deadline.TotalHours;
            lead.ReturnToPool(now,
                $"Devolvido à fila em {now:dd/MM/yyyy HH:mm}: sem ação de {brokerName} em {hours} horas.");
            returned++;
        }

        if (returned > 0) await unitOfWork.SaveChangesAsync(cancellationToken);
        return returned;
    }
}

/// <summary>
/// Distribui pela Roleta do Dia de cada equipe os leads da fila da equipe que entraram hoje (horário de Brasília). Um
/// lead devolvido não volta para o mesmo corretor quando há outro na roleta. Leads sem equipe não são distribuídos.
/// </summary>
public sealed record DistributePoolLeadsCommand : ICommand<int>;

internal sealed class DistributePoolLeadsCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock)
    : ICommandHandler<DistributePoolLeadsCommand, int>
{
    public async Task<int> Handle(DistributePoolLeadsCommand command, CancellationToken cancellationToken)
    {
        var now = clock.GetLocalNow().ToOffset(Appointment.BusinessOffset);
        var today = DateOnly.FromDateTime(now.DateTime);
        var days = (await unitOfWork.Repository<RouletteDay>().ListAsync(
                d => d.Date == today && d.ManagerId != null, cancellationToken))
            .Where(d => d.IsRunning)
            .ToList();
        if (days.Count == 0) return 0;

        var startOfDay = new DateTimeOffset(today.ToDateTime(TimeOnly.MinValue), Appointment.BusinessOffset);
        var origins = Catalogs.RouletteOriginIds.ToList();
        var teams = days.Select(d => d.ManagerId).ToList();
        var leads = await unitOfWork.Repository<Lead>().ListAsync(
            l => l.StageId == Catalogs.PoolStageId && l.BrokerId == null && origins.Contains(l.OriginId) &&
                 teams.Contains(l.ManagerId) &&
                 (l.ReturnedToPoolAt != null ? l.ReturnedToPoolAt >= startOfDay : l.CreatedAt >= startOfDay),
            cancellationToken);
        if (leads.Count == 0) return 0;

        foreach (var day in days)
        {
            // Ordem de chegada na fila: criação ou devolução.
            foreach (var lead in leads.Where(l => l.ManagerId == day.ManagerId).OrderBy(l => l.ReturnedToPoolAt ?? l.CreatedAt))
            {
                var brokerId = day.TakeNext(now)!;
                if (brokerId == lead.ReturnedFromBrokerId && day.BrokerIds.Count > 1) brokerId = day.TakeNext(now)!;
                lead.AssignBroker(brokerId, now);
            }
        }

        await unitOfWork.SaveChangesAsync(cancellationToken);
        return leads.Count;
    }
}
