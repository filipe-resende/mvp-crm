using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Infrastructure.Persistence;

public sealed class CrmDbContext(DbContextOptions<CrmDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<Stage> Stages => Set<Stage>();
    public DbSet<Broker> Brokers => Set<Broker>();
    public DbSet<Origin> Origins => Set<Origin>();
    public DbSet<SourcePage> SourcePages => Set<SourcePage>();
    public DbSet<IncomeRange> IncomeRanges => Set<IncomeRange>();
    public DbSet<Typology> Typologies => Set<Typology>();
    public DbSet<Lead> Leads => Set<Lead>();
    public DbSet<LeadEvent> LeadEvents => Set<LeadEvent>();
    public DbSet<DashboardDailyMetric> DashboardDaily => Set<DashboardDailyMetric>();
    public DbSet<BrokerDailyMetric> BrokerDaily => Set<BrokerDailyMetric>();
    public DbSet<QueueItem> DailyQueue => Set<QueueItem>();
    public DbSet<Interaction> Interactions => Set<Interaction>();
    public DbSet<Sale> Sales => Set<Sale>();
    public DbSet<DutyShift> DutySchedule => Set<DutyShift>();
    public DbSet<LeadHistoryEntry> LeadHistory => Set<LeadHistoryEntry>();
    public DbSet<LeadImport> LeadImports => Set<LeadImport>();
    public DbSet<Account> Accounts => Set<Account>();
    public DbSet<InviteCode> InviteCodes => Set<InviteCode>();
    public DbSet<RouletteDay> RouletteDays => Set<RouletteDay>();
    public DbSet<MetaAdsSettings> MetaAdsSettings => Set<MetaAdsSettings>();
    public DbSet<TeamSheet> TeamSheets => Set<TeamSheet>();
    public DbSet<ReceivedSheet> ReceivedSheets => Set<ReceivedSheet>();
    public DbSet<LeadSheet> LeadSheets => Set<LeadSheet>();
    public DbSet<DeletedSheetLead> DeletedSheetLeads => Set<DeletedSheetLead>();
    public DbSet<OriginVariant> OriginVariants => Set<OriginVariant>();
    public DbSet<BrokerStats> BrokerStats => Set<BrokerStats>();
    public DbSet<Stand> Stands => Set<Stand>();
    public DbSet<Appointment> Appointments => Set<Appointment>();
    public DbSet<Goal> Goals => Set<Goal>();
    public DbSet<Launch> Launches => Set<Launch>();
    public DbSet<LaunchUnit> LaunchUnits => Set<LaunchUnit>();
    public DbSet<Proposal> Proposals => Set<Proposal>();
    public DbSet<ProposalImage> ProposalImages => Set<ProposalImage>();
    public DbSet<CaixaSettings> CaixaSettings => Set<CaixaSettings>();
    public DbSet<ScheduleShift> ScheduleShifts => Set<ScheduleShift>();

    protected override void OnModelCreating(ModelBuilder modelBuilder) =>
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(CrmDbContext).Assembly);

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        // Padrões: textos curtos (nvarchar(200)) e dinheiro com 2 casas; exceções ficam nas configurações.
        configurationBuilder.Properties<string>().HaveMaxLength(200);
        configurationBuilder.Properties<decimal>().HavePrecision(18, 2);
    }
}
