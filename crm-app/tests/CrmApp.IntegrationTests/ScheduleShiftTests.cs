using System.Net;
using System.Net.Http.Json;
using CrmApp.IntegrationTests.Infrastructure;

namespace CrmApp.IntegrationTests;

/// <summary>Turnos de escala da Agenda pela API: quem pode escalar, conflito de horário e o que cada um vê.</summary>
public class ScheduleShiftTests(CrmApiFactory factory) : IClassFixture<CrmApiFactory>
{
    private static object Shift(string brokerId, string date, string start, string end, string kind = "plantao-stand") =>
        new { brokerId, kind, description = "Plantão do fim de semana", date, startsAt = start, endsAt = end };

    [Fact]
    public async Task Gerente_escala_corretor_da_equipe_e_o_turno_aparece_na_agenda()
    {
        var manager = await factory.LoginAsync(DevLogins.Manager);

        var created = await (await manager.PostAsJsonAsync("/api/scheduleShifts",
                Shift(DevLogins.BrokerId, "2026-12-12", "08:00:00", "17:00:00")))
            .ReadJsonAsync(HttpStatusCode.Created);
        Assert.Equal("plantao-stand", created.Str("kind"));

        var week = await (await manager.GetAsync("/api/scheduleShifts?from=2026-12-07&to=2026-12-13"))
            .ReadJsonAsync(HttpStatusCode.OK);
        Assert.Contains(created.Str("id"), week.EnumerateArray().Select(s => s.Str("id")));
    }

    [Fact]
    public async Task Turno_sobreposto_do_mesmo_corretor_responde_409()
    {
        var manager = await factory.LoginAsync(DevLogins.Manager);
        await (await manager.PostAsJsonAsync("/api/scheduleShifts",
            Shift(DevLogins.BrokerId, "2026-12-15", "08:00:00", "12:00:00"))).ReadJsonAsync(HttpStatusCode.Created);

        var clash = await manager.PostAsJsonAsync("/api/scheduleShifts",
            Shift(DevLogins.BrokerId, "2026-12-15", "11:00:00", "17:00:00", "acao-externa"));
        var afterwards = await manager.PostAsJsonAsync("/api/scheduleShifts",
            Shift(DevLogins.BrokerId, "2026-12-15", "12:00:00", "17:00:00", "acao-externa"));

        Assert.Equal(HttpStatusCode.Conflict, clash.StatusCode);
        Assert.Equal(HttpStatusCode.Created, afterwards.StatusCode);
    }

    [Fact]
    public async Task Fim_antes_do_inicio_responde_400()
    {
        var manager = await factory.LoginAsync(DevLogins.Manager);

        var response = await manager.PostAsJsonAsync("/api/scheduleShifts",
            Shift(DevLogins.BrokerId, "2026-12-16", "17:00:00", "08:00:00"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Gerente_nao_escala_corretor_de_outra_equipe_e_corretor_nao_escala_ninguem()
    {
        var manager = await factory.LoginAsync(DevLogins.Manager);
        var broker = await factory.LoginAsync(DevLogins.Broker);

        var otherTeam = await manager.PostAsJsonAsync("/api/scheduleShifts",
            Shift(DevLogins.OtherBrokerId, "2026-12-17", "08:00:00", "17:00:00"));
        var byBroker = await broker.PostAsJsonAsync("/api/scheduleShifts",
            Shift(DevLogins.BrokerId, "2026-12-17", "08:00:00", "17:00:00"));

        Assert.Equal(HttpStatusCode.Forbidden, otherTeam.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, byBroker.StatusCode);
    }

    [Fact]
    public async Task Corretor_ve_so_os_proprios_turnos()
    {
        var regional = await factory.LoginAsync(DevLogins.Regional);
        var broker = await factory.LoginAsync(DevLogins.Broker);
        await (await regional.PostAsJsonAsync("/api/scheduleShifts",
            Shift(DevLogins.BrokerId, "2026-12-18", "08:00:00", "12:00:00"))).ReadJsonAsync(HttpStatusCode.Created);
        await (await regional.PostAsJsonAsync("/api/scheduleShifts",
            Shift(DevLogins.OtherBrokerId, "2026-12-18", "08:00:00", "12:00:00"))).ReadJsonAsync(HttpStatusCode.Created);

        var shifts = await (await broker.GetAsync("/api/scheduleShifts?from=2026-12-18&to=2026-12-18"))
            .ReadJsonAsync(HttpStatusCode.OK);

        Assert.NotEmpty(shifts.EnumerateArray());
        Assert.All(shifts.EnumerateArray(), s => Assert.Equal(DevLogins.BrokerId, s.Str("brokerId")));
    }
}
