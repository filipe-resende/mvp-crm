using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Features.LeadDistribution;
using CrmApp.IntegrationTests.Infrastructure;
using Microsoft.Extensions.DependencyInjection;

namespace CrmApp.IntegrationTests;

/// <summary>
/// Jornada do lead de ponta a ponta pela API: a gerência cadastra e encaminha, o corretor recebe o alerta, inicia o
/// atendimento e agenda; o prazo de 6 dias devolve à fila só o lead que não foi agendado.
/// </summary>
public class LeadJourneyTests(CrmApiFactory factory) : IClassFixture<CrmApiFactory>
{
    private static object NewLead(string name, string phone, string? brokerId) => new
    {
        stageId = "encaminhar",
        name,
        temperature = "quente",
        awareness = "NC1",
        primaryPhone = phone,
        originId = "meta-ads",
        brokerId,
    };

    internal static async Task<JsonElement> CreateLeadAsync(HttpClient client, string name, string phone, string? brokerId) =>
        await (await client.PostAsJsonAsync("/api/leads", NewLead(name, phone, brokerId))).ReadJsonAsync(HttpStatusCode.Created);

    private async Task<int> RunSixDayRuleAsync() =>
        await factory.WithScopeAsync(sp =>
            sp.GetRequiredService<ISender>().Send(new ReturnStaleLeadsCommand(TimeSpan.FromDays(6))));

    [Fact]
    public async Task Lead_encaminhado_agendado_fica_com_o_corretor_e_o_nao_agendado_volta_para_a_fila()
    {
        var manager = await factory.LoginAsync(DevLogins.Manager);
        var broker = await factory.LoginAsync(DevLogins.Broker);

        // 1. Gerência cadastra dois leads já encaminhados ao corretor da equipe.
        var scheduled = await CreateLeadAsync(manager, "Cliente Agendado", "(31) 98888-0001", DevLogins.BrokerId);
        var forgotten = await CreateLeadAsync(manager, "Cliente Esquecido", "(31) 98888-0002", DevLogins.BrokerId);
        Assert.Equal(DevLogins.ManagerTeam, scheduled.Str("managerId"));

        // 2. O corretor vê os dois no alerta de lead novo.
        var offers = await (await broker.GetAsync("/api/leads/offers")).ReadJsonAsync(HttpStatusCode.OK);
        var offerIds = offers.EnumerateArray().Select(l => l.Str("id")).ToList();
        Assert.Contains(scheduled.Str("id"), offerIds);
        Assert.Contains(forgotten.Str("id"), offerIds);

        // 3. Inicia o atendimento dos dois: vão para Tentativa de Contato.
        foreach (var id in new[] { scheduled.Str("id"), forgotten.Str("id") })
        {
            var started = await (await broker.PostAsync($"/api/leads/{id}/accept", null)).ReadJsonAsync(HttpStatusCode.OK);
            Assert.Equal("tentativa-contato", started.Str("stageId"));
        }

        // 4. Agenda uma visita só com o primeiro; o segundo só muda de etapa (não segura mais o lead).
        var stands = await (await broker.GetAsync("/api/stands")).ReadJsonAsync(HttpStatusCode.OK);
        var appointment = await (await broker.PostAsJsonAsync("/api/appointments", new
        {
            title = "Visita ao decorado",
            kind = "visita",
            standId = stands[0].Str("id"),
            leadId = scheduled.Str("id"),
            scheduledAt = CrmApiFactory.Today.AddDays(1).AddHours(4),
        })).ReadJsonAsync(HttpStatusCode.Created);
        Assert.Equal(DevLogins.BrokerId, appointment.Str("brokerId"));
        await (await broker.PatchAsJsonAsync($"/api/leads/{forgotten.Str("id")}", new { stageId = "conversa-iniciada" }))
            .ReadJsonAsync(HttpStatusCode.OK);

        // 5. Ainda no prazo: nada volta.
        factory.Clock.Advance(TimeSpan.FromDays(5));
        Assert.Equal(0, await RunSixDayRuleAsync());

        // 6. Passados 6 dias: só o lead sem agendamento volta para a fila, sem corretor e com a nota.
        factory.Clock.Advance(TimeSpan.FromDays(1) + TimeSpan.FromMinutes(1));
        Assert.Equal(1, await RunSixDayRuleAsync());

        // O token de 8 h venceu nesses 6 dias: entra de novo.
        manager = await factory.LoginAsync(DevLogins.Manager);
        broker = await factory.LoginAsync(DevLogins.Broker);
        var kept = await (await manager.GetAsync($"/api/leads/{scheduled.Str("id")}")).ReadJsonAsync(HttpStatusCode.OK);
        Assert.Equal(DevLogins.BrokerId, kept.Str("brokerId"));

        var returned = await (await manager.GetAsync($"/api/leads/{forgotten.Str("id")}")).ReadJsonAsync(HttpStatusCode.OK);
        Assert.Null(returned.Str("brokerId"));
        Assert.Equal("encaminhar", returned.Str("stageId"));
        Assert.Contains("não agendou com o lead em 6 dias", returned.Str("notes"));

        // 7. O lead devolvido some da carteira do corretor.
        var mine = await (await broker.GetAsync("/api/leads")).ReadJsonAsync(HttpStatusCode.OK);
        Assert.DoesNotContain(forgotten.Str("id"), mine.EnumerateArray().Select(l => l.Str("id")));
    }
}
