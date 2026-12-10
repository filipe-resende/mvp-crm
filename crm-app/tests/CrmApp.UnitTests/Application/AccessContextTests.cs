using CrmApp.Application.Common;

namespace CrmApp.UnitTests.Application;

public class AccessContextTests
{
    private static readonly AccessContext Director = new("23", "diretor", null, null);
    private static readonly AccessContext Manager = new("9", "gerente", "9", "laura-muniz");
    private static readonly AccessContext Broker = new("1", "corretor", "9", "arthur-amaral");

    [Fact]
    public void Quem_ve_todas_as_equipes_escolhe_qualquer_equipe_ou_nenhuma()
    {
        Assert.Equal("15", Director.ResolveTeam("15"));
        Assert.Null(Director.ResolveTeam(null));
        Assert.Null(Director.ResolveTeam("  "));
    }

    [Fact]
    public void Gerente_fica_na_propria_equipe()
    {
        Assert.Equal("9", Manager.ResolveTeam(null));
        Assert.Equal("9", Manager.ResolveTeam("9"));
    }

    [Fact]
    public void Gerente_que_pede_outra_equipe_recebe_403()
    {
        Assert.Throws<ForbiddenException>(() => Manager.ResolveTeam("15"));
        Assert.Throws<ForbiddenException>(() => Manager.EnsureTeam("15"));
    }

    [Fact]
    public void Operacoes_da_gerencia_sao_proibidas_ao_corretor()
    {
        Assert.Throws<ForbiddenException>(() => Broker.EnsureManagement());
        Manager.EnsureManagement();
    }
}
