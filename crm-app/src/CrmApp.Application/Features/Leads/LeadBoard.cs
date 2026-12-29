using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.Leads;

/// <summary>Uma coluna do quadro do pipeline: o total filtrado da etapa e uma página dos leads (mais recentes primeiro).</summary>
public sealed record LeadBoardColumnDto(string StageId, int Total, IReadOnlyList<LeadDto> Leads);

/// <summary>
/// Quadro do pipeline paginado por coluna (rolagem infinita): sem <c>StageId</c>, a primeira página de cada etapa; com
/// <c>StageId</c>, a página <c>Skip</c>/<c>Take</c> daquela etapa. Os filtros são os do quadro, aplicados no servidor
/// para o total da coluna valer para todos os leads e não só os já carregados.
/// <para><c>BrokerId</c>: id do corretor ou <c>unassigned</c> (sem corretor). <c>SourcePageId</c>: id ou <c>none</c>.
/// <c>Temperatures</c> e <c>Awareness</c>: listas separadas por vírgula. <c>CreatedFrom</c>/<c>CreatedTo</c>: dias
/// (aaaa-mm-dd, horário de Brasília) inclusivos. <c>Scope</c> (corretor): <c>mine</c> (padrão) ou <c>forwarded</c>
/// (os que ele encaminhou a colegas).</para>
/// </summary>
public sealed record GetLeadBoardQuery(
    string? StageId = null,
    int Skip = 0,
    int Take = GetLeadBoardQuery.DefaultTake,
    string? ManagerId = null,
    string? BrokerId = null,
    string? OriginId = null,
    string? SourcePageId = null,
    string? IncomeRangeId = null,
    string? TypologyId = null,
    string? Temperatures = null,
    string? Awareness = null,
    DateOnly? CreatedFrom = null,
    DateOnly? CreatedTo = null,
    string? Scope = null) : IQuery<IReadOnlyList<LeadBoardColumnDto>>
{
    public const int DefaultTake = 10;
    public const int MaxTake = 50;
}

internal sealed class GetLeadBoardQueryHandler(IReadDbContext db, ICurrentAccess currentAccess)
    : IQueryHandler<GetLeadBoardQuery, IReadOnlyList<LeadBoardColumnDto>>
{
    public async Task<IReadOnlyList<LeadBoardColumnDto>> Handle(GetLeadBoardQuery q, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var leads = Filter(BaseLeads(access, q), q, access);
        var skip = Math.Max(0, q.Skip);
        var take = Math.Clamp(q.Take, 1, GetLeadBoardQuery.MaxTake);

        var stageIds = q.StageId is not null
            ? [q.StageId]
            : await db.Query<Stage>().OrderBy(s => s.Order).Select(s => s.Id).ToListAsync(cancellationToken);

        var totals = await leads.Where(l => stageIds.Contains(l.StageId))
            .GroupBy(l => l.StageId)
            .Select(g => new { StageId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(g => g.StageId, g => g.Count, cancellationToken);

        var columns = new List<LeadBoardColumnDto>(stageIds.Count);
        foreach (var stageId in stageIds)
        {
            var total = totals.GetValueOrDefault(stageId);
            var page = total <= skip
                ? []
                : await leads.Where(l => l.StageId == stageId)
                    .OrderByDescending(l => l.CreatedAt).ThenBy(l => l.Id)
                    .Skip(skip).Take(take)
                    .ToListAsync(cancellationToken);
            columns.Add(new LeadBoardColumnDto(stageId, total, page.Select(l => l.ToDto()).ToList()));
        }
        return columns;
    }

    /// <summary>
    /// Leads do quadro. Corretor ("Meu Pipeline"): os dele e, em Encaminhar ("Lead Recebido"), também os que a roleta
    /// ofereceu a ele e seguem sem corretor: ficam como histórico do que ele recebeu, sem serem dele (ele pode iniciar o
    /// atendimento). O lead fica só com o último corretor a quem foi oferecido: oferecido ao próximo, sai do histórico
    /// do anterior.
    /// "Encaminhados por mim": os que ele passou a outro corretor.
    /// Gerente: os da equipe dele. Gerente regional: só os dele (sem equipe); ao passar para um gerente ou corretor, o
    /// lead sai do quadro. Ele segue vendo todas as equipes nas outras telas e aqui se pedir uma (<c>ManagerId</c>).
    /// </summary>
    private IQueryable<Lead> BaseLeads(AccessContext access, GetLeadBoardQuery q)
    {
        if (access.Role == Catalogs.RegionalManagerRole && string.IsNullOrWhiteSpace(q.ManagerId))
            return db.Query<Lead>().Where(l => l.ManagerId == null);
        if (!access.IsBroker) return db.Query<Lead>().VisibleTo(access);
        var me = access.BrokerId;
        if (q.Scope == "forwarded")
            return db.Query<Lead>().Where(l => l.ForwardedByBrokerId == me && l.BrokerId != me);
        var offers = db.Query<LeadEvent>().Where(e => e.Kind == LeadEvent.Offered);
        return db.Query<Lead>().Where(l => l.BrokerId == me ||
            (l.BrokerId == null && l.StageId == Catalogs.PoolStageId &&
             offers.Where(e => e.LeadId == l.Id).OrderByDescending(e => e.At).Select(e => e.BrokerId).FirstOrDefault() == me));
    }

    private static IQueryable<Lead> Filter(IQueryable<Lead> leads, GetLeadBoardQuery q, AccessContext access)
    {
        if (access.ResolveTeam(q.ManagerId) is { } team && !access.IsBroker) leads = leads.Where(l => l.ManagerId == team);

        if (q.BrokerId == "unassigned") leads = leads.Where(l => l.BrokerId == null);
        else if (!string.IsNullOrEmpty(q.BrokerId)) leads = leads.Where(l => l.BrokerId == q.BrokerId);
        if (!string.IsNullOrEmpty(q.OriginId)) leads = leads.Where(l => l.OriginId == q.OriginId);
        if (q.SourcePageId == "none") leads = leads.Where(l => l.SourcePageId == null);
        else if (!string.IsNullOrEmpty(q.SourcePageId)) leads = leads.Where(l => l.SourcePageId == q.SourcePageId);
        if (!string.IsNullOrEmpty(q.IncomeRangeId)) leads = leads.Where(l => l.IncomeRangeId == q.IncomeRangeId);
        if (!string.IsNullOrEmpty(q.TypologyId)) leads = leads.Where(l => l.TypologyId == q.TypologyId);
        if (Split(q.Temperatures) is { Count: > 0 } temperatures) leads = leads.Where(l => temperatures.Contains(l.Temperature));
        if (Split(q.Awareness) is { Count: > 0 } awareness) leads = leads.Where(l => awareness.Contains(l.Awareness));
        if (q.CreatedFrom is { } from)
        {
            var start = new DateTimeOffset(from.ToDateTime(TimeOnly.MinValue), Appointment.BusinessOffset);
            leads = leads.Where(l => l.CreatedAt >= start);
        }
        if (q.CreatedTo is { } to)
        {
            var end = new DateTimeOffset(to.AddDays(1).ToDateTime(TimeOnly.MinValue), Appointment.BusinessOffset);
            leads = leads.Where(l => l.CreatedAt < end);
        }
        return leads;
    }

    private static List<string> Split(string? csv) =>
        string.IsNullOrWhiteSpace(csv)
            ? []
            : csv.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList();
}
