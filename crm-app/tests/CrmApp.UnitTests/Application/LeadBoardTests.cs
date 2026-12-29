using CrmApp.Application.Common;
using CrmApp.Application.Features.Leads;
using CrmApp.Domain.Entities;
using static CrmApp.UnitTests.TestData;

namespace CrmApp.UnitTests.Application;

/// <summary>Quais leads cada cargo vê no quadro do Pipeline.</summary>
public class LeadBoardTests : ReportQueryTestBase
{
    private static readonly AccessContext Director = new("diretor", "diretor", null, null);

    public LeadBoardTests()
    {
        Db.Stages.Add(new Stage("encaminhar", 1, "Encaminhar", 0, "primary", true));
        Db.SaveChanges();
        AddLead("regional", null, null, At(9), stageId: "encaminhar");
        AddLead("equipe-9", null, Team9, At(9), stageId: "encaminhar");
        AddLead("equipe-9-corretor", Arthur, Team9, At(9), stageId: "encaminhar");
        AddLead("equipe-15", null, Team15, At(9), stageId: "encaminhar");
    }

    private async Task<List<string>> Board(AccessContext access, string? managerId = null, string? stageId = null)
    {
        var column = Assert.Single(await new GetLeadBoardQueryHandler(Read, As(access))
            .Handle(new GetLeadBoardQuery(StageId: stageId, ManagerId: managerId), CancellationToken.None));
        Assert.Equal(column.Total, column.Leads.Count);
        return column.Leads.Select(l => l.Id).Order(StringComparer.Ordinal).ToList();
    }

    [Fact]
    public async Task Regional_ve_so_os_leads_dele_sem_equipe()
    {
        Assert.Equal(["regional"], await Board(Regional));
        Assert.Equal(["regional"], await Board(Regional, stageId: "encaminhar"));
        Assert.Equal(["equipe-15"], await Board(Regional, managerId: Team15));
    }

    [Fact]
    public async Task Gerente_ve_so_a_equipe_dele_e_diretor_ve_todas()
    {
        Assert.Equal(["equipe-9", "equipe-9-corretor"], await Board(Manager9));
        Assert.Equal(["equipe-15"], await Board(Manager15));
        Assert.Equal(4, (await Board(Director)).Count);
    }
}
