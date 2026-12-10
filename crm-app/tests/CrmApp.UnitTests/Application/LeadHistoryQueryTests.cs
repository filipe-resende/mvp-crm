using CrmApp.Application.Common;
using CrmApp.Application.Features.LeadHistory;
using CrmApp.Domain.Entities;
using static CrmApp.UnitTests.TestData;

namespace CrmApp.UnitTests.Application;

/// <summary>
/// Base histórica dos Relatórios e do Painel do Gerente (<c>leadHistory</c>): marcos do funil calculados dos eventos e
/// da agenda, redistribuição e filtros. Aberta: todos os cargos veem os leads de todas as equipes.
/// </summary>
public class LeadHistoryQueryTests : ReportQueryTestBase
{
    private Task<IReadOnlyList<LeadHistoryDto>> History(AccessContext access, string? brokerId = null,
        string? originId = null, string? stageId = null, DateTimeOffset? from = null, DateTimeOffset? to = null) =>
        new GetLeadHistoryQueryHandler(Read, As(access))
            .Handle(new GetLeadHistoryQuery(brokerId, originId, stageId, from, to), CancellationToken.None);

    private void AddVisit(string id, string leadId, DateTimeOffset createdAt, DateTimeOffset scheduledAt)
    {
        Db.Appointments.Add(new Appointment(id, Visit(leadId, Arthur, scheduledAt), "agendada", createdAt));
        Db.SaveChanges();
    }

    [Fact]
    public async Task Marcos_do_funil_saem_dos_eventos_e_da_agenda()
    {
        AddLead("H1", Arthur, Team9, At(1), stageId: "venda-concluida");
        AddJourney("H1", Arthur, At(1),
            "tentativa-contato", "conversa-iniciada", "visita-agendada", "visita-realizada",
            "proposta-apresentada", "negociacao-pasta", "venda-concluida");
        // A primeira visita foi marcada (dia 3) antes da mudança de etapa para Visita Agendada (dia 4).
        AddVisit("ag1", "H1", createdAt: At(3), scheduledAt: At(5, 15));
        AddVisit("ag2", "H1", createdAt: At(5), scheduledAt: At(6, 15));

        var lead = Assert.Single(await History(Regional));

        Assert.Equal(At(2), lead.FirstContactAt);
        Assert.Equal(At(8), lead.LastContactAt);
        Assert.Equal(At(3), lead.ScheduledAt);
        Assert.Equal(At(6, 15), lead.VisitScheduledFor);
        Assert.Equal(At(5), lead.VisitedAt);
        Assert.Equal(At(6), lead.NegotiationAt);
        Assert.Equal(At(8), lead.ClosedAt);
        Assert.Equal(Team9, lead.ManagerId);
        Assert.False(lead.Redistributed);
    }

    [Fact]
    public async Task Lead_sem_movimento_tem_os_marcos_vazios()
    {
        AddLead("H1", Arthur, Team9, At(1));

        var lead = Assert.Single(await History(Regional));

        Assert.Null(lead.FirstContactAt);
        Assert.Null(lead.LastContactAt);
        Assert.Null(lead.ScheduledAt);
        Assert.Null(lead.VisitScheduledFor);
        Assert.Null(lead.VisitedAt);
        Assert.Null(lead.NegotiationAt);
        Assert.Null(lead.ClosedAt);
    }

    [Fact]
    public async Task Agendamento_pela_etapa_sem_visita_na_agenda_tambem_conta()
    {
        AddLead("H1", Arthur, Team9, At(1));
        AddJourney("H1", Arthur, At(1), "tentativa-contato", "visita-agendada");

        Assert.Equal(At(3), Assert.Single(await History(Regional)).ScheduledAt);
    }

    [Fact]
    public async Task Primeiro_contato_e_a_saida_de_Encaminhar()
    {
        AddLead("H1", Arthur, Team9, At(1));
        // Entrou direto em Conversa Iniciada (sem passar por Encaminhar): sem 1º contato.
        AddEvent("H1", LeadEvent.StageChanged, "conversa-iniciada", "retorno", Arthur, At(3));

        var lead = Assert.Single(await History(Regional));

        Assert.Null(lead.FirstContactAt);
        Assert.Equal(At(3), lead.LastContactAt);
    }

    [Fact]
    public async Task Redistribuido_quando_volta_para_a_fila_e_encaminhado_ou_recebido_mais_de_uma_vez()
    {
        AddLead("normal", Arthur, Team9, At(1));
        AddEvent("normal", LeadEvent.Received, null, "encaminhar", Arthur, At(1));
        AddLead("devolvido", Arthur, Team9, At(1), configure: l => l.ReturnToPool(At(8), "Devolvido."));
        AddLead("encaminhado", Laura, Team9, At(1), configure: l => l.MarkForwardedBy(Arthur));
        AddLead("duas-vezes", Laura, Team9, At(1));
        AddEvent("duas-vezes", LeadEvent.Received, null, "encaminhar", Arthur, At(1));
        AddEvent("duas-vezes", LeadEvent.Received, null, "encaminhar", Laura, At(2));

        var byId = (await History(Regional)).ToDictionary(l => l.Id, l => l.Redistributed);

        Assert.False(byId["normal"]);
        Assert.True(byId["devolvido"]);
        Assert.True(byId["encaminhado"]);
        Assert.True(byId["duas-vezes"]);
    }

    [Fact]
    public async Task Lead_oferecido_pela_roleta_conta_para_o_corretor_da_oferta()
    {
        AddLead("oferecido", null, Team9, At(2), stageId: "encaminhar", configure: l => l.Offer(Arthur, At(2)));
        AddLead("na-fila", null, Team9, At(3), stageId: "encaminhar");

        var leads = await History(Regional);

        Assert.Equal(Arthur, leads.Single(l => l.Id == "oferecido").BrokerId);
        Assert.Null(leads.Single(l => l.Id == "na-fila").BrokerId);
    }

    [Fact]
    public async Task Todos_os_cargos_veem_os_leads_de_todas_as_equipes()
    {
        AddLead("a", Arthur, Team9, At(1));
        AddLead("v", Vitor, Team15, At(2));
        AddLead("sem-equipe", null, null, At(3), stageId: "encaminhar");

        foreach (var access in new[] { Regional, Manager9, Manager15, BrokerArthur })
            Assert.Equal(["a", "v", "sem-equipe"], (await History(access)).Select(l => l.Id));
    }

    [Fact]
    public async Task Filtros_por_corretor_origem_etapa_e_data_de_entrada_em_ordem_de_entrada()
    {
        AddLead("c", Arthur, Team9, At(5), originId: "indicacao", stageId: "retorno");
        AddLead("a", Arthur, Team9, At(1));
        AddLead("b", Laura, Team9, At(3));
        AddLead("o", null, Team9, At(4), stageId: "encaminhar", configure: l => l.Offer(Laura, At(4)));

        Assert.Equal(["a", "b", "o", "c"], (await History(Regional)).Select(l => l.Id));
        Assert.Equal(["a", "c"], (await History(Regional, brokerId: Arthur)).Select(l => l.Id));
        // O filtro de corretor também traz o lead que está oferecido a ele.
        Assert.Equal(["b", "o"], (await History(Regional, brokerId: Laura)).Select(l => l.Id));
        Assert.Equal(["c"], (await History(Regional, originId: "indicacao")).Select(l => l.Id));
        Assert.Equal(["c"], (await History(Regional, stageId: "retorno")).Select(l => l.Id));
        Assert.Equal(["b", "o"], (await History(Regional, from: At(3), to: At(4))).Select(l => l.Id));
        Assert.Empty(await History(Regional, brokerId: Arthur, originId: "site-forja"));
    }
}
