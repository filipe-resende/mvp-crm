using CrmApp.Application.Common;
using CrmApp.Domain.Entities;
using CrmApp.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using static CrmApp.UnitTests.TestData;

namespace CrmApp.UnitTests.Application;

/// <summary>
/// Base dos testes das consultas de Dashboard e Relatórios: banco em memória com duas equipes e eventos gravados à mão
/// (assim cada teste controla exatamente as passagens por etapa).
/// Equipe 9 (gerente "9"): Arthur e Laura. Equipe 15 (gerente "15"): Vitor.
/// </summary>
public abstract class ReportQueryTestBase : IDisposable
{
    protected const string Arthur = "arthur";
    protected const string Laura = "laura";
    protected const string Vitor = "vitor";
    protected const string Team9 = "9";
    protected const string Team15 = "15";

    protected static readonly AccessContext Regional = new("regional", "gerente-regional", null, null);
    protected static readonly AccessContext Manager9 = new(Team9, "gerente", Team9, null);
    protected static readonly AccessContext Manager15 = new(Team15, "gerente", Team15, null);
    protected static readonly AccessContext BrokerArthur = new("conta-arthur", "corretor", Team9, Arthur);
    protected static readonly AccessContext BrokerVitor = new("conta-vitor", "corretor", Team15, Vitor);

    protected readonly CrmDbContext Db;

    protected ReportQueryTestBase()
    {
        Db = new CrmDbContext(new DbContextOptionsBuilder<CrmDbContext>()
            .UseInMemoryDatabase($"reports-{Guid.NewGuid()}").Options);
        foreach (var (id, team) in new[] { (Arthur, Team9), (Laura, Team9), (Vitor, Team15) })
        {
            Db.Brokers.Add(new Broker(id, id, id));
            var account = new Account($"conta-{id}", id, null, "corretor", "ativo", null, null, At(1), id, null, null);
            account.AssignManager(team);
            Db.Accounts.Add(account);
        }
        Db.SaveChanges();
    }

    public void Dispose()
    {
        Db.Dispose();
        GC.SuppressFinalize(this);
    }

    private protected ReadDbContext Read => new(Db);

    protected static ICurrentAccess As(AccessContext access) => new FixedAccess(access);

    /// <summary>Lead na equipe <paramref name="team"/>, criado em <paramref name="createdAt"/>.</summary>
    protected Lead AddLead(string id, string? brokerId, string? team, DateTimeOffset createdAt,
        string stageId = "tentativa-contato", string temperature = "quente", string originId = "meta-ads",
        Action<Lead>? configure = null)
    {
        var data = LeadData(stageId, brokerId) with { Temperature = temperature, OriginId = originId };
        var lead = new Lead(id, data, createdAt);
        lead.AssignTeam(team);
        configure?.Invoke(lead);
        Db.Leads.Add(lead);
        Db.SaveChanges();
        return lead;
    }

    protected void AddEvent(string leadId, string kind, string? from, string to, string? brokerId, DateTimeOffset at)
    {
        Db.LeadEvents.Add(new LeadEvent(leadId, kind, from, to, brokerId, at));
        Db.SaveChanges();
    }

    /// <summary>Entrada no CRM e uma sequência de mudanças de etapa (cada uma um dia depois, às 10h).</summary>
    protected void AddJourney(string leadId, string? brokerId, DateTimeOffset enteredAt, params string[] stages)
    {
        AddEvent(leadId, LeadEvent.Entered, null, "encaminhar", brokerId, enteredAt);
        var from = "encaminhar";
        var at = enteredAt;
        foreach (var stage in stages)
        {
            at = at.AddDays(1);
            AddEvent(leadId, LeadEvent.StageChanged, from, stage, brokerId, at);
            from = stage;
        }
    }

    private sealed class FixedAccess(AccessContext access) : ICurrentAccess
    {
        public Task<AccessContext> GetAsync(CancellationToken cancellationToken) => Task.FromResult(access);
    }
}
