using CrmApp.Application.Common;
using CrmApp.Application.Features.Dashboard;
using CrmApp.Domain.Entities;
using static CrmApp.UnitTests.TestData;

namespace CrmApp.UnitTests.Application;

/// <summary>Leads recebidos por dia e planilha (aba "Leads Recebidos" do Dashboard).</summary>
public class LeadsReceivedTests : ReportQueryTestBase
{
    private Task<LeadsReceivedDto> Get(AccessContext access) =>
        new GetLeadsReceivedQueryHandler(Read, As(access)).Handle(new GetLeadsReceivedQuery(), CancellationToken.None);

    [Fact]
    public async Task Conta_por_dia_de_Brasilia_e_planilha()
    {
        Db.LeadSheets.Add(new LeadSheet("s-regional", null, LeadSheet.ByShare, At(1), "Regional"));
        Db.LeadSheets.Add(new LeadSheet("s-vazia", null, LeadSheet.ByShare, At(1), "Sem leads"));
        AddLead("a", null, null, At(9), configure: l => l.MarkImportedFrom("s-regional"));
        // 01:00 UTC do dia 10 ainda é dia 9 em Brasília.
        AddLead("b", null, null, new DateTimeOffset(2026, 12, 10, 1, 0, 0, TimeSpan.Zero),
            configure: l => l.MarkImportedFrom("s-regional"));
        AddLead("c", null, Team9, At(10), configure: l => l.MarkImportedFrom("s-desconectada"));
        AddLead("d", Arthur, Team9, At(10));

        var result = await Get(Regional);

        Assert.Equal(
        [
            new LeadsReceivedDayDto(new DateOnly(2026, 12, 9), "s-regional", 2),
            new LeadsReceivedDayDto(new DateOnly(2026, 12, 10), null, 1),
            new LeadsReceivedDayDto(new DateOnly(2026, 12, 10), "s-desconectada", 1),
        ], result.Days);
        Assert.Equal(3, result.Sheets.Count);
        Assert.Contains(new LeadsReceivedSheetDto("s-regional", "Regional", "Pipeline do regional", true), result.Sheets);
        Assert.Contains(new LeadsReceivedSheetDto("s-desconectada", null, null, false), result.Sheets);
    }

    [Fact]
    public async Task Gerente_e_corretor_nao_acessam()
    {
        await Assert.ThrowsAsync<ForbiddenException>(() => Get(Manager9));
        await Assert.ThrowsAsync<ForbiddenException>(() => Get(BrokerArthur));
    }
}
