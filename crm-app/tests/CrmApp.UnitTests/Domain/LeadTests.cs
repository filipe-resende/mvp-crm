using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using static CrmApp.UnitTests.TestData;

namespace CrmApp.UnitTests.Domain;

public class LeadTests
{
    [Fact]
    public void Lead_criado_com_corretor_comeca_o_prazo_na_criacao()
    {
        var lead = NewLead(brokerId: "ana", createdAt: At(2));

        Assert.Equal(At(2), lead.AssignedAt);
    }

    [Fact]
    public void Lead_criado_sem_corretor_nao_tem_prazo()
    {
        Assert.Null(NewLead().AssignedAt);
    }

    [Fact]
    public void Roleta_so_oferece_o_lead_sem_passar_o_corretor()
    {
        var lead = NewLead();

        lead.Offer("ana", At(3));

        Assert.Null(lead.BrokerId);
        Assert.Equal("ana", lead.OfferedToBrokerId);
        Assert.Equal(At(3), lead.OfferedAt);
    }

    [Fact]
    public void Nao_oferece_lead_que_ja_tem_corretor()
    {
        var lead = NewLead(brokerId: "ana");

        Assert.Throws<DomainException>(() => lead.Offer("bruno", At(3)));
    }

    [Fact]
    public void Iniciar_atendimento_passa_o_lead_ao_corretor_e_reinicia_o_prazo()
    {
        var lead = NewLead();
        lead.Offer("ana", At(3));

        lead.AcceptOffer("ana", "tentativa-contato", At(3, 10, 1));

        Assert.Equal("ana", lead.BrokerId);
        Assert.Equal("tentativa-contato", lead.StageId);
        Assert.Equal(At(3, 10, 1), lead.AssignedAt);
        Assert.Null(lead.OfferedToBrokerId);
    }

    [Fact]
    public void Outro_corretor_nao_aceita_oferta_que_nao_e_dele()
    {
        var lead = NewLead();
        lead.Offer("ana", At(3));

        Assert.Throws<DomainException>(() => lead.AcceptOffer("bruno", "tentativa-contato", At(3)));
    }

    [Fact]
    public void Oferta_vence_em_um_minuto()
    {
        var lead = NewLead();
        lead.Offer("ana", At(3));

        Assert.False(lead.IsOfferExpired(At(3).AddSeconds(59)));
        Assert.True(lead.IsOfferExpired(At(3).AddMinutes(1)));
    }

    [Fact]
    public void Oferta_recusada_volta_para_a_fila_lembrando_quem_recusou()
    {
        var lead = NewLead();
        lead.Offer("ana", At(3));

        lead.EndOffer(At(3, 10, 1));

        Assert.Null(lead.OfferedToBrokerId);
        Assert.Equal("ana", lead.ReturnedFromBrokerId);
        Assert.Equal(At(3, 10, 1), lead.ReturnedToPoolAt);
    }

    [Fact]
    public void Devolver_a_fila_tira_o_corretor_volta_para_encaminhar_e_anota_o_motivo()
    {
        var lead = NewLead(stageId: "conversa-iniciada", brokerId: "ana");

        lead.ReturnToPool(At(9), "Devolvido à fila: sem agendamento.");

        Assert.Null(lead.BrokerId);
        Assert.Null(lead.AssignedAt);
        Assert.Equal(Catalogs.PoolStageId, lead.StageId);
        Assert.Equal("ana", lead.ReturnedFromBrokerId);
        Assert.Equal(At(9), lead.ReturnedToPoolAt);
        Assert.EndsWith("Devolvido à fila: sem agendamento.", lead.Notes);
    }

    [Fact]
    public void Trocar_o_corretor_reinicia_o_prazo_e_mudar_so_a_etapa_nao()
    {
        var lead = NewLead(brokerId: "ana", createdAt: At(1));

        lead.Update(lead.ToData() with { StageId = "conversa-iniciada" }, At(4));
        Assert.Equal(At(1), lead.AssignedAt);

        lead.Update(lead.ToData() with { BrokerId = "bruno" }, At(5));
        Assert.Equal(At(5), lead.AssignedAt);
    }

    [Fact]
    public void Encaminhar_a_mao_cancela_a_oferta_da_roleta()
    {
        var lead = NewLead();
        lead.Offer("ana", At(3));

        lead.Update(lead.ToData() with { BrokerId = "bruno" }, At(3, 11));

        Assert.Null(lead.OfferedToBrokerId);
        Assert.Equal("bruno", lead.BrokerId);
    }

    [Theory]
    [InlineData("gelado")]
    [InlineData("")]
    public void Temperatura_fora_do_catalogo_e_recusada(string temperature)
    {
        Assert.Throws<DomainException>(() => new Lead("x", LeadData() with { Temperature = temperature }, At(1)));
    }
}
