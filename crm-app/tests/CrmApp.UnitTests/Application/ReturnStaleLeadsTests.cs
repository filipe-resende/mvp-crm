using CrmApp.Application.Features.LeadDistribution;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using CrmApp.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;
using static CrmApp.UnitTests.TestData;

namespace CrmApp.UnitTests.Application;

/// <summary>
/// Prazo do Lead Recebido: 6 dias corridos para agendar. Só agendamento segura o lead; mudar de etapa não.
/// Roda o handler de verdade, com o UnitOfWork e um banco em memória.
/// </summary>
public class ReturnStaleLeadsTests : IDisposable
{
    private static readonly TimeSpan SixDays = TimeSpan.FromDays(6);
    private readonly CrmDbContext _db;
    private readonly FakeTimeProvider _clock = new(At(20));

    public ReturnStaleLeadsTests()
    {
        _clock.SetLocalTimeZone(TimeZoneInfo.CreateCustomTimeZone("Brasilia", Brasilia, "Brasilia", "Brasilia"));
        _db = new CrmDbContext(new DbContextOptionsBuilder<CrmDbContext>()
            .UseInMemoryDatabase($"stale-{Guid.NewGuid()}").Options);
        foreach (var (id, order) in new[]
                 {
                     ("encaminhar", 1), ("tentativa-contato", 2), ("conversa-iniciada", 3), ("visita-agendada", 7),
                 })
            _db.Stages.Add(new Stage(id, order, id, 1, "neutral", false));
        _db.Origins.Add(new Origin("meta-ads", "Meta ADS", 1));
        _db.Brokers.Add(new Broker("ana", "Ana Lima", "Ana"));
        _db.Stands.Add(new Stand("stand-castelo", "Stand Castelo"));
        _db.SaveChanges();
    }

    public void Dispose() => _db.Dispose();

    private async Task<int> RunAsync()
    {
        var handler = new ReturnStaleLeadsCommandHandler(new UnitOfWork(_db, _clock), new ReadDbContext(_db), _clock);
        var returned = await handler.Handle(new ReturnStaleLeadsCommand(SixDays), CancellationToken.None);
        _db.ChangeTracker.Clear();
        return returned;
    }

    private void AddLead(string id, string stageId, DateTimeOffset receivedAt)
    {
        _db.Leads.Add(NewLead(id, stageId, "ana", receivedAt));
        _db.SaveChanges();
    }

    private Lead Lead(string id) => _db.Leads.AsNoTracking().Single(l => l.Id == id);

    [Fact]
    public async Task Lead_sem_agendamento_ha_mais_de_6_dias_volta_para_a_fila_com_nota()
    {
        AddLead("lead-1", "conversa-iniciada", At(13, 9));

        Assert.Equal(1, await RunAsync());

        var lead = Lead("lead-1");
        Assert.Null(lead.BrokerId);
        Assert.Equal(Catalogs.PoolStageId, lead.StageId);
        Assert.Equal("ana", lead.ReturnedFromBrokerId);
        Assert.Contains("Ana Lima não agendou com o lead em 6 dias", lead.Notes);
    }

    [Fact]
    public async Task Lead_dentro_do_prazo_continua_com_o_corretor()
    {
        AddLead("lead-1", "tentativa-contato", At(14, 11));

        Assert.Equal(0, await RunAsync());
        Assert.Equal("ana", Lead("lead-1").BrokerId);
    }

    [Fact]
    public async Task Mudar_de_etapa_nao_segura_o_lead()
    {
        AddLead("lead-1", "encaminhar", At(10));
        var lead = _db.Leads.Single();
        lead.Update(lead.ToData() with { StageId = "conversa-iniciada" }, At(18));
        _db.SaveChanges();

        Assert.Equal(1, await RunAsync());
    }

    [Fact]
    public async Task Agendamento_depois_de_receber_o_lead_segura_o_lead()
    {
        AddLead("lead-1", "conversa-iniciada", At(10));
        _db.Appointments.Add(new Appointment("ag1", Visit("lead-1", "ana", At(22)), "agendada", At(12)));
        _db.SaveChanges();

        Assert.Equal(0, await RunAsync());
        Assert.Equal("ana", Lead("lead-1").BrokerId);
    }

    [Fact]
    public async Task Agendamento_cancelado_ou_de_antes_do_recebimento_nao_conta()
    {
        AddLead("lead-1", "conversa-iniciada", At(10));
        AddLead("lead-2", "conversa-iniciada", At(10));
        _db.Appointments.Add(new Appointment("ag1", Visit("lead-1", "ana", At(22)), "cancelada", At(12)));
        _db.Appointments.Add(new Appointment("ag2", Visit("lead-2", "ana", At(22)), "agendada", At(9)));
        _db.SaveChanges();

        Assert.Equal(2, await RunAsync());
    }

    [Fact]
    public async Task Lead_que_ja_passou_da_visita_nao_volta_para_a_fila()
    {
        AddLead("lead-1", "visita-agendada", At(1));

        Assert.Equal(0, await RunAsync());
    }

    [Fact]
    public async Task Devolucao_atualiza_os_contadores_das_etapas()
    {
        AddLead("lead-1", "conversa-iniciada", At(10));

        await RunAsync();

        Assert.Equal(0, _db.Stages.AsNoTracking().Single(s => s.Id == "conversa-iniciada").Total);
        Assert.Equal(2, _db.Stages.AsNoTracking().Single(s => s.Id == "encaminhar").Total);
    }
}
