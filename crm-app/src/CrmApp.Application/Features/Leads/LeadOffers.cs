using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Application.Features.LeadDistribution;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.Leads;

/// <summary>
/// Alerta de lead novo do corretor logado: ofertas abertas da roleta (o lead ainda não é dele: só passa a ser quando ele
/// inicia o atendimento, em até 1 min) e leads encaminhados a ele à mão ainda em "Lead Recebido".
/// </summary>
public sealed record GetMyLeadOffersQuery : IQuery<IReadOnlyList<LeadDto>>;

internal sealed class GetMyLeadOffersQueryHandler(IReadDbContext db, ICurrentAccess currentAccess)
    : IQueryHandler<GetMyLeadOffersQuery, IReadOnlyList<LeadDto>>
{
    public async Task<IReadOnlyList<LeadDto>> Handle(GetMyLeadOffersQuery query, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        if (access.BrokerId is not { } me) return [];
        var offers = await db.Query<Lead>()
            .Where(l => (l.OfferedToBrokerId == me && l.BrokerId == null) ||
                        (l.BrokerId == me && l.StageId == Catalogs.PoolStageId))
            .OrderBy(l => l.OfferedAt ?? l.AssignedAt)
            .ToListAsync(cancellationToken);
        return offers.Select(l => l.ToDto()).ToList();
    }
}

/// <summary>
/// "Iniciar atendimento" de um lead oferecido (ou já oferecido antes e ainda sem corretor, no histórico de "Lead
/// Recebido"): o lead passa a ser do corretor, entra na equipe dele e vai para Tentativa de Contato.
/// </summary>
public sealed record AcceptLeadOfferCommand(string Id) : ICommand<LeadDto>;

internal sealed class AcceptLeadOfferCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock, ICurrentAccess currentAccess)
    : ICommandHandler<AcceptLeadOfferCommand, LeadDto>
{
    /// <summary>Primeira etapa do atendimento.</summary>
    private const string FirstContactStageId = "tentativa-contato";

    public async Task<LeadDto> Handle(AcceptLeadOfferCommand c, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var me = access.BrokerId ?? throw new ForbiddenException("Só corretores iniciam atendimento de leads da roleta.");
        var lead = await unitOfWork.GetRequiredAsync<Lead>(c.Id, cancellationToken);
        // Clique repetido (ou em duas abas): o atendimento já começou.
        if (lead.BrokerId == me && lead.StageId != Catalogs.PoolStageId) return lead.ToDto();
        var now = clock.GetLocalNow();

        var fromStage = lead.StageId;
        if (lead.BrokerId == me && lead.StageId == Catalogs.PoolStageId)
            lead.Update(lead.ToData() with { StageId = FirstContactStageId }, now); // encaminhado à mão: só inicia
        else if (lead.OfferedToBrokerId == me && !lead.IsOfferExpired(now))
            lead.AcceptOffer(me, FirstContactStageId, now);
        else if ((await unitOfWork.Repository<LeadEvent>()
                     .ListAsync(e => e.LeadId == lead.Id && e.Kind == LeadEvent.Offered, cancellationToken))
                 .MaxBy(e => e.At)?.BrokerId == me)
            lead.PullFromPool(me, FirstContactStageId, now); // histórico: foi oferecido por último a ele
        else
            lead.AcceptOffer(me, FirstContactStageId, now); // nunca foi dele: explica que não está oferecido
        // Pela Roleta Geral o lead pode estar sem equipe (ou em outra): passa para a equipe de quem o atende.
        var teams = await LeadDistributionRules.BrokerTeamsAsync(unitOfWork, [me], cancellationToken);
        if (teams.GetValueOrDefault(me) is { } team) lead.AssignTeam(team);
        await LeadCounters.MoveAsync(unitOfWork, fromStage, lead.StageId, lead.OriginId, lead.OriginId, cancellationToken);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return lead.ToDto();
    }
}

/// <summary>"Passar para o próximo": o corretor recusa a oferta e a roleta oferece o lead a outro no próximo ciclo.</summary>
public sealed record DeclineLeadOfferCommand(string Id) : ICommand;

internal sealed class DeclineLeadOfferCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock, ICurrentAccess currentAccess)
    : ICommandHandler<DeclineLeadOfferCommand, Unit>
{
    public async Task<Unit> Handle(DeclineLeadOfferCommand c, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var lead = await unitOfWork.GetRequiredAsync<Lead>(c.Id, cancellationToken);
        if (access.BrokerId is null || lead.OfferedToBrokerId != access.BrokerId) return Unit.Value; // já não é dele
        lead.EndOffer(clock.GetLocalNow());
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}
