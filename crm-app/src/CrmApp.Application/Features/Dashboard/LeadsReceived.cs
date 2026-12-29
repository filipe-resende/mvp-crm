using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Application.Features.MetaAds;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.Dashboard;

/// <summary>Planilha com leads no CRM ou conectada. <c>Connected</c> false = já foi desconectada, mas os leads ficaram.</summary>
public sealed record LeadsReceivedSheetDto(string Id, string? Title, string? TeamName, bool Connected);

/// <summary>Leads recebidos no dia; <c>SheetId</c> null = leads que não vieram de planilha conectada (cadastro, importação).</summary>
public sealed record LeadsReceivedDayDto(DateOnly Date, string? SheetId, int Count);

public sealed record LeadsReceivedDto(IReadOnlyList<LeadsReceivedSheetDto> Sheets, IReadOnlyList<LeadsReceivedDayDto> Days);

/// <summary>
/// Leads recebidos por dia (de Brasília) e planilha, só para quem vê todas as equipes. O dia é o do cadastro no
/// formulário (<c>created_time</c>) ou, sem essa data na planilha, o da importação. Leads excluídos não contam.
/// </summary>
public sealed record GetLeadsReceivedQuery : IQuery<LeadsReceivedDto>;

internal sealed class GetLeadsReceivedQueryHandler(IReadDbContext db, ICurrentAccess currentAccess)
    : IQueryHandler<GetLeadsReceivedQuery, LeadsReceivedDto>
{
    public async Task<LeadsReceivedDto> Handle(GetLeadsReceivedQuery query, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        access.EnsureAllTeams();

        var leads = await db.Query<Lead>().Select(l => new { l.CreatedAt, l.SourceSheetId }).ToListAsync(cancellationToken);
        var days = leads
            .GroupBy(l => (Day: DateOnly.FromDateTime(l.CreatedAt.ToOffset(Appointment.BusinessOffset).DateTime), l.SourceSheetId))
            .OrderBy(g => g.Key.Day).ThenBy(g => g.Key.SourceSheetId, StringComparer.Ordinal)
            .Select(g => new LeadsReceivedDayDto(g.Key.Day, g.Key.SourceSheetId, g.Count()))
            .ToList();

        var connected = await db.Query<LeadSheet>().Select(s => new { s.Id, s.Title, s.ManagerId }).ToListAsync(cancellationToken);
        var teamIds = connected.Where(s => s.ManagerId != null).Select(s => s.ManagerId!).Distinct().ToList();
        var teamNames = await db.Query<Account>().Where(a => teamIds.Contains(a.Id))
            .ToDictionaryAsync(a => a.Id, a => a.Name, cancellationToken);
        var connectedIds = connected.Select(s => s.Id).ToHashSet(StringComparer.Ordinal);

        var sheets = connected
            .Select(s => new LeadsReceivedSheetDto(s.Id, s.Title, s.ManagerId is null
                ? GetTeamSheetsQueryHandler.RegionalTeamName
                : teamNames.GetValueOrDefault(s.ManagerId, s.ManagerId), true))
            .Concat(days.Where(d => d.SheetId != null && !connectedIds.Contains(d.SheetId)).Select(d => d.SheetId!).Distinct()
                .Select(id => new LeadsReceivedSheetDto(id, null, null, false)))
            .ToList();
        return new LeadsReceivedDto(sheets, days);
    }
}
