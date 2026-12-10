using CrmApp.Application.Common;
using CrmApp.Application.Features.Sales;
using CrmApp.Domain.Entities;
using static CrmApp.UnitTests.TestData;

namespace CrmApp.UnitTests.Application;

/// <summary>Vendas da Performance do Dia (<c>sales</c>): abertas a todos os cargos, filtros e ordem.</summary>
public class SalesQueryTests : ReportQueryTestBase
{
    private Task<IReadOnlyList<SaleDto>> Sales(AccessContext access, string? brokerId = null,
        DateTimeOffset? from = null, DateTimeOffset? to = null) =>
        new GetSalesQueryHandler(Read, As(access))
            .Handle(new GetSalesQuery(brokerId, from, to), CancellationToken.None);

    public SalesQueryTests()
    {
        Db.Sales.AddRange(
            new Sale("s-arthur", Arthur, "Cliente A", 500_000, At(8)),
            new Sale("s-laura", Laura, "Cliente L", 300_000, At(10)),
            new Sale("s-vitor", Vitor, "Cliente V", 900_000, At(9)));
        Db.SaveChanges();
    }

    [Fact]
    public async Task Vendas_da_mais_recente_para_a_mais_antiga()
    {
        Assert.Equal(["s-laura", "s-vitor", "s-arthur"], (await Sales(Regional)).Select(s => s.Id));
    }

    [Fact]
    public async Task Todos_os_cargos_veem_as_vendas_de_todas_as_equipes()
    {
        foreach (var access in new[] { Manager9, Manager15, BrokerArthur, BrokerVitor })
            Assert.Equal(["s-laura", "s-vitor", "s-arthur"], (await Sales(access)).Select(s => s.Id));
    }

    [Fact]
    public async Task Filtros_de_corretor_e_periodo()
    {
        var sale = Assert.Single(await Sales(Regional, brokerId: Vitor));
        Assert.Equal(new SaleDto("s-vitor", Vitor, "Cliente V", 900_000, At(9)), sale);
        Assert.Equal(["s-vitor", "s-arthur"], (await Sales(Regional, from: At(8), to: At(9))).Select(s => s.Id));
        Assert.Equal(["s-vitor"], (await Sales(BrokerArthur, brokerId: Vitor)).Select(s => s.Id));
    }
}
