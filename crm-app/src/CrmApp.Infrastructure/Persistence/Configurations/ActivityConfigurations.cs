using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace CrmApp.Infrastructure.Persistence.Configurations;

internal sealed class DashboardDailyConfiguration : IEntityTypeConfiguration<DashboardDailyMetric>
{
    public void Configure(EntityTypeBuilder<DashboardDailyMetric> b)
    {
        b.ToTable("DashboardDaily");
        b.HasStringKey();
        b.HasIndex(m => m.Date).IsUnique();

        b.OwnsMany(m => m.StagePassages, p =>
        {
            p.ToTable("DashboardDailyStagePassages");
            p.WithOwner().HasForeignKey("DashboardDailyId");
            p.Property<string>("DashboardDailyId").HasMaxLength(Keys.IdLength);
            p.Property(x => x.StageId).HasMaxLength(Keys.IdLength);
            p.HasKey("DashboardDailyId", nameof(Domain.ValueObjects.StagePassage.StageId));
            p.HasOne<Stage>().WithMany().HasForeignKey(x => x.StageId).OnDelete(DeleteBehavior.Restrict);
        });

        b.OwnsMany(m => m.OriginLeads, o =>
        {
            o.ToTable("DashboardDailyOriginLeads");
            o.WithOwner().HasForeignKey("DashboardDailyId");
            o.Property<string>("DashboardDailyId").HasMaxLength(Keys.IdLength);
            o.Property(x => x.OriginId).HasMaxLength(Keys.IdLength);
            o.HasKey("DashboardDailyId", nameof(Domain.ValueObjects.OriginLeadCount.OriginId));
            o.HasOne<Origin>().WithMany().HasForeignKey(x => x.OriginId).OnDelete(DeleteBehavior.Restrict);
        });
    }
}

internal sealed class BrokerDailyConfiguration : IEntityTypeConfiguration<BrokerDailyMetric>
{
    public void Configure(EntityTypeBuilder<BrokerDailyMetric> b)
    {
        b.ToTable("BrokerDaily");
        b.HasStringKey();
        b.Property(m => m.BrokerId).HasMaxLength(Keys.IdLength);
        b.HasIndex(m => new { m.Date, m.BrokerId }).IsUnique();
        b.HasOne<Broker>().WithMany().HasForeignKey(m => m.BrokerId).OnDelete(DeleteBehavior.Restrict);

        b.OwnsMany(m => m.StagePassages, p =>
        {
            p.ToTable("BrokerDailyStagePassages");
            p.WithOwner().HasForeignKey("BrokerDailyId");
            p.Property<string>("BrokerDailyId").HasMaxLength(Keys.IdLength);
            p.Property(x => x.StageId).HasMaxLength(Keys.IdLength);
            p.HasKey("BrokerDailyId", nameof(Domain.ValueObjects.StagePassage.StageId));
            p.HasOne<Stage>().WithMany().HasForeignKey(x => x.StageId).OnDelete(DeleteBehavior.Restrict);
        });
    }
}

internal sealed class BrokerStatsConfiguration : IEntityTypeConfiguration<BrokerStats>
{
    public void Configure(EntityTypeBuilder<BrokerStats> b)
    {
        b.ToTable("BrokerStats");
        b.HasStringKey();
        b.HasOne<Broker>().WithOne().HasForeignKey<BrokerStats>(s => s.Id).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class SaleConfiguration : IEntityTypeConfiguration<Sale>
{
    public void Configure(EntityTypeBuilder<Sale> b)
    {
        b.ToTable("Sales");
        b.HasStringKey();
        b.Property(s => s.BrokerId).HasMaxLength(Keys.IdLength);
        b.HasOne<Broker>().WithMany().HasForeignKey(s => s.BrokerId).OnDelete(DeleteBehavior.Restrict);
        b.HasIndex(s => s.ClosedAt);
    }
}

internal sealed class DutyShiftConfiguration : IEntityTypeConfiguration<DutyShift>
{
    public void Configure(EntityTypeBuilder<DutyShift> b)
    {
        b.ToTable("DutySchedule");
        b.HasStringKey();
        b.HasIndex(s => s.Date).IsUnique();
        b.Ignore(s => s.BrokerIds);

        b.OwnsMany(s => s.Brokers, slot =>
        {
            slot.ToTable("DutyScheduleBrokers");
            slot.WithOwner().HasForeignKey("DutyShiftId");
            slot.Property<string>("DutyShiftId").HasMaxLength(Keys.IdLength);
            slot.Property(x => x.BrokerId).HasMaxLength(Keys.IdLength);
            slot.HasKey("DutyShiftId", nameof(Domain.ValueObjects.BrokerSlot.BrokerId));
            slot.HasOne<Broker>().WithMany().HasForeignKey(x => x.BrokerId).OnDelete(DeleteBehavior.Restrict);
        });
    }
}

internal sealed class LeadHistoryConfiguration : IEntityTypeConfiguration<LeadHistoryEntry>
{
    public void Configure(EntityTypeBuilder<LeadHistoryEntry> b)
    {
        b.ToTable("LeadHistory");
        b.HasStringKey();
        b.Property(h => h.Phone).HasMaxLength(30);
        b.Property(h => h.Temperature).HasMaxLength(20);
        b.Property(h => h.Awareness).HasMaxLength(10);
        foreach (var fk in new[] { nameof(LeadHistoryEntry.BrokerId), nameof(LeadHistoryEntry.OriginId), nameof(LeadHistoryEntry.StageId) })
            b.Property(fk).HasMaxLength(Keys.IdLength);

        b.HasOne<Broker>().WithMany().HasForeignKey(h => h.BrokerId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<Origin>().WithMany().HasForeignKey(h => h.OriginId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<Stage>().WithMany().HasForeignKey(h => h.StageId).OnDelete(DeleteBehavior.Restrict);
        b.HasIndex(h => h.CreatedAt);
    }
}

internal sealed class QueueItemConfiguration : IEntityTypeConfiguration<QueueItem>
{
    public void Configure(EntityTypeBuilder<QueueItem> b)
    {
        b.ToTable("DailyQueue");
        b.HasStringKey();
        b.Property(q => q.Kind).HasMaxLength(20);
        b.Property(q => q.Phone).HasMaxLength(30);
        b.Property(q => q.BrokerId).HasMaxLength(Keys.IdLength);
        b.Property(q => q.StageId).HasMaxLength(Keys.IdLength);
        b.HasOne<Broker>().WithMany().HasForeignKey(q => q.BrokerId).OnDelete(DeleteBehavior.SetNull);
        b.HasOne<Stage>().WithMany().HasForeignKey(q => q.StageId).OnDelete(DeleteBehavior.Restrict);
        b.HasIndex(q => q.DueDate);
    }
}

internal sealed class InteractionConfiguration : IEntityTypeConfiguration<Interaction>
{
    public void Configure(EntityTypeBuilder<Interaction> b)
    {
        b.ToTable("Interactions");
        b.HasStringKey();
        b.Property(i => i.Kind).HasMaxLength(20);
        b.Property(i => i.QueueItemId).HasMaxLength(Keys.IdLength);
        b.Property(i => i.BrokerId).HasMaxLength(Keys.IdLength);
        b.HasOne<QueueItem>().WithMany().HasForeignKey(i => i.QueueItemId).OnDelete(DeleteBehavior.Cascade);
        b.HasOne<Broker>().WithMany().HasForeignKey(i => i.BrokerId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class LeadEventConfiguration : IEntityTypeConfiguration<LeadEvent>
{
    public void Configure(EntityTypeBuilder<LeadEvent> b)
    {
        b.ToTable("LeadEvents");
        b.HasStringKey();
        b.Property(e => e.LeadId).HasMaxLength(Keys.IdLength);
        b.Property(e => e.Kind).HasMaxLength(20);
        b.Property(e => e.FromStageId).HasMaxLength(Keys.IdLength);
        b.Property(e => e.ToStageId).HasMaxLength(Keys.IdLength);
        b.Property(e => e.BrokerId).HasMaxLength(Keys.IdLength);
        b.Property(e => e.ActorAccountId).HasMaxLength(Keys.IdLength);
        b.Property(e => e.ActorName).HasMaxLength(200);
        // Excluir o lead leva junto os eventos dele.
        b.HasOne<Lead>().WithMany().HasForeignKey(e => e.LeadId).OnDelete(DeleteBehavior.Cascade);
        b.HasIndex(e => e.At);
        b.HasIndex(e => new { e.LeadId, e.At });
    }
}
