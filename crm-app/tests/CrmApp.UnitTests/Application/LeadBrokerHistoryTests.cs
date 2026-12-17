using CrmApp.Application.Abstractions.Services;
using CrmApp.Application.Common;
using CrmApp.Application.Features.Leads;
using CrmApp.Domain.Entities;
using CrmApp.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;
using static CrmApp.UnitTests.TestData;

namespace CrmApp.UnitTests.Application;

/// <summary>Histórico de passagem do lead pelos corretores (ficha "Lead Completo" do Pipeline).</summary>
public class LeadBrokerHistoryTests
{
    private static LeadEvent Ev(string kind, string? brokerId, DateTimeOffset at, string toStage = "encaminhar",
        string? by = null) =>
        new("lead-1", kind, null, toStage, brokerId, at, by is null ? null : $"conta-{by}", by);

    private sealed class FakeUser(string? id) : ICurrentUser
    {
        public string? Id => id;
        public bool IsAuthenticated => id is not null;
    }

    private static IReadOnlyList<LeadBrokerPassageDto> Build(Lead lead, params LeadEvent[] events) =>
        LeadBrokerHistory.Build(events, lead, id => id.ToUpperInvariant());

    [Fact]
    public void Oferta_recusada_aceite_agendamento_volta_para_a_fila_e_nova_oferta()
    {
        var lead = NewLead();
        lead.Offer("caio", At(13, 12));

        var history = Build(lead,
            Ev(LeadEvent.Entered, null, At(13, 9)),
            Ev(LeadEvent.Offered, "ana", At(13, 9, 1)),
            Ev(LeadEvent.OfferEnded, "ana", At(13, 9, 2), by: "Ana Lima"),
            Ev(LeadEvent.Offered, "bia", At(13, 9, 3)),
            // Aceite: mudança de etapa e entrada no mesmo salvamento (a entrada vem primeiro).
            Ev(LeadEvent.StageChanged, "bia", At(13, 9, 4), "tentativa-contato", by: "Bia Souza"),
            Ev(LeadEvent.Received, "bia", At(13, 9, 4), "tentativa-contato", by: "Bia Souza"),
            Ev(LeadEvent.StageChanged, "bia", At(13, 10), "visita-agendada", by: "Bia Souza"),
            // Não fez a visita no prazo: volta para a fila.
            Ev(LeadEvent.StageChanged, null, At(13, 11), "encaminhar"),
            Ev(LeadEvent.Left, "bia", At(13, 11)),
            Ev(LeadEvent.Offered, "caio", At(13, 12)));

        Assert.Collection(history,
            p =>
            {
                Assert.Equal(("ana", LeadPassageKinds.Offer, LeadPassageOutcomes.OfferEnded), (p.BrokerId, p.Kind, p.Outcome));
                // A roleta ofereceu (sistema); a Ana recusou.
                Assert.Equal((null, "Ana Lima"), (p.StartedBy, p.EndedBy));
            },
            p => Assert.Equal(("bia", LeadPassageKinds.Offer, LeadPassageOutcomes.Accepted), (p.BrokerId, p.Kind, p.Outcome)),
            p =>
            {
                Assert.Equal(("bia", LeadPassageKinds.Service, LeadPassageOutcomes.ReturnedToPool), (p.BrokerId, p.Kind, p.Outcome));
                Assert.Equal("BIA", p.BrokerName);
                Assert.Equal(["tentativa-contato", "visita-agendada"], p.Steps.Select(s => s.StageId));
                Assert.All(p.Steps, s => Assert.Equal("Bia Souza", s.By));
                Assert.Equal("Bia Souza", p.StartedBy);
                // Voltou para a fila pelo prazo vencido: sem usuário, é o sistema.
                Assert.Equal(At(13, 11), p.EndedAt);
                Assert.Null(p.EndedBy);
            },
            p =>
            {
                Assert.Equal(("caio", LeadPassageKinds.Offer, LeadPassageOutcomes.Waiting), (p.BrokerId, p.Kind, p.Outcome));
                Assert.Null(p.EndedAt);
            });
    }

    [Fact]
    public void Encaminhado_de_um_corretor_para_outro_passa_adiante()
    {
        var lead = NewLead(brokerId: "bia", stageId: "conversa-iniciada");

        var history = Build(lead,
            Ev(LeadEvent.Received, "ana", At(13, 9)),
            Ev(LeadEvent.Left, "ana", At(13, 10)),
            Ev(LeadEvent.Received, "bia", At(13, 10)));

        Assert.Equal([LeadPassageOutcomes.PassedOn, LeadPassageOutcomes.Current], history.Select(p => p.Outcome));
    }

    [Fact]
    public void Eventos_antigos_sem_saida_registrada_sao_deduzidos()
    {
        var lead = NewLead();

        var history = Build(lead,
            Ev(LeadEvent.Offered, "ana", At(13, 9)),
            Ev(LeadEvent.Offered, "bia", At(13, 10)),
            Ev(LeadEvent.Received, "bia", At(13, 10, 1), "tentativa-contato"),
            // Voltou para a fila sem corretor (antes da "saida" existir).
            Ev(LeadEvent.StageChanged, null, At(13, 12), "encaminhar"));

        Assert.Equal(
            [LeadPassageOutcomes.OfferEnded, LeadPassageOutcomes.Accepted, LeadPassageOutcomes.ReturnedToPool],
            history.Select(p => p.Outcome));
    }

    [Fact]
    public void Salvar_grava_oferta_encerrada_e_saida_do_corretor()
    {
        var clock = new FakeTimeProvider(At(13, 10));
        using var db = new CrmDbContext(new DbContextOptionsBuilder<CrmDbContext>()
            .UseInMemoryDatabase($"history-{Guid.NewGuid()}").Options);
        var offered = NewLead("ofertado");
        offered.Offer("ana", At(13, 9));
        var assigned = NewLead("atribuido", stageId: "tentativa-contato", brokerId: "bia");
        db.Leads.AddRange(offered, assigned);
        db.SaveChanges();

        offered.EndOffer(At(13, 10));
        assigned.ReturnToPool(At(13, 10), "Sem agendamento no prazo.");
        new UnitOfWork(db, clock).SaveChangesAsync().GetAwaiter().GetResult();

        var events = db.LeadEvents.AsNoTracking().ToList();
        Assert.Contains(events, e => e is { LeadId: "ofertado", Kind: LeadEvent.OfferEnded, BrokerId: "ana" });
        Assert.Contains(events, e => e is { LeadId: "atribuido", Kind: LeadEvent.Left, BrokerId: "bia" });
    }

    [Fact]
    public async Task Evento_guarda_quem_fez_a_alteracao()
    {
        var clock = new FakeTimeProvider(At(13, 10));
        await using var db = new CrmDbContext(new DbContextOptionsBuilder<CrmDbContext>()
            .UseInMemoryDatabase($"actor-{Guid.NewGuid()}").Options);
        db.Accounts.Add(new Account("conta-laura", "Laura Muniz", null, "gerente", "ativo", null, null, At(1), null,
            "user-laura", null));
        var lead = NewLead("lead-a", stageId: "tentativa-contato", brokerId: "bia");
        var other = NewLead("lead-b", stageId: "tentativa-contato", brokerId: "bia");
        db.Leads.AddRange(lead, other);
        db.SaveChanges();

        // A gerente tira o lead da corretora (requisição com usuário).
        lead.ReturnToPool(At(13, 10), "Removido pela gerente.");
        await new UnitOfWork(db, clock, new FakeUser("user-laura")).SaveChangesAsync();
        // A rotina de prazo devolve o outro (sem usuário).
        other.ReturnToPool(At(13, 10), "Sem agendamento no prazo.");
        await new UnitOfWork(db, clock, new FakeUser(null)).SaveChangesAsync();

        var left = db.LeadEvents.AsNoTracking().Where(e => e.Kind == LeadEvent.Left).ToList();
        Assert.Contains(left, e => e is { LeadId: "lead-a", ActorAccountId: "conta-laura", ActorName: "Laura Muniz" });
        Assert.Contains(left, e => e is { LeadId: "lead-b", ActorAccountId: null, ActorName: null });
    }

    private sealed class FakeAccess(AccessContext access) : ICurrentAccess
    {
        public Task<AccessContext> GetAsync(CancellationToken cancellationToken) => Task.FromResult(access);
    }

    [Theory]
    [InlineData("gerente", true)]
    [InlineData("gerente-regional", true)]
    [InlineData("diretor", false)]
    [InlineData("superadmin", false)]
    [InlineData("corretor", false)]
    public async Task Historico_so_para_gerente_e_gerente_regional(string role, bool allowed)
    {
        await using var db = new CrmDbContext(new DbContextOptionsBuilder<CrmDbContext>()
            .UseInMemoryDatabase($"roles-{Guid.NewGuid()}").Options);
        var lead = NewLead(brokerId: "bia");
        lead.AssignTeam("equipe");
        db.Leads.Add(lead);
        db.SaveChanges();
        var access = new AccessContext("conta", role, role == "gerente" ? "equipe" : null, role == "corretor" ? "bia" : null);
        var handler = new GetLeadBrokerHistoryQueryHandler(new ReadDbContext(db), new FakeAccess(access));

        var query = handler.Handle(new GetLeadBrokerHistoryQuery(lead.Id), CancellationToken.None);

        if (allowed) Assert.Empty(await query);
        else await Assert.ThrowsAsync<ForbiddenException>(() => query);
    }
}
