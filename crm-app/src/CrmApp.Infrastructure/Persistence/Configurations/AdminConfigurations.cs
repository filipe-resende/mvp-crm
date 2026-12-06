using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace CrmApp.Infrastructure.Persistence.Configurations;

internal sealed class LeadImportConfiguration : IEntityTypeConfiguration<LeadImport>
{
    public void Configure(EntityTypeBuilder<LeadImport> b)
    {
        b.ToTable("LeadImports");
        b.HasStringKey();
        b.Property(i => i.Source).HasMaxLength(20);
        b.Property(i => i.Status).HasMaxLength(20);
        b.Property(i => i.FileName).HasMaxLength(260);
        b.Property(i => i.Content).HasMaxLength(-1); // nvarchar(max): texto colado do WhatsApp
        b.HasIndex(i => i.RequestedAt);

        b.OwnsOne(i => i.Summary, s =>
        {
            s.WithOwner().HasForeignKey("Id");
            s.Property<string>("Id").HasMaxLength(Keys.IdLength);
            s.Property(x => x.Created).HasColumnName("SummaryCreated");
            s.Property(x => x.Duplicated).HasColumnName("SummaryDuplicated");
            s.Property(x => x.Invalid).HasColumnName("SummaryInvalid");
        });
    }
}

internal sealed class AccountConfiguration : IEntityTypeConfiguration<Account>
{
    public void Configure(EntityTypeBuilder<Account> b)
    {
        b.ToTable("Accounts");
        b.HasStringKey();
        b.Property(a => a.Email).HasMaxLength(254);
        b.HasIndex(a => a.Email).IsUnique().HasFilter("[Email] IS NOT NULL");
        b.Property(a => a.Role).HasMaxLength(20);
        b.Property(a => a.Status).HasMaxLength(20);
        b.Property(a => a.Phone).HasMaxLength(30);
        b.Property(a => a.Creci).HasMaxLength(40);
        b.Property(a => a.BrokerId).HasMaxLength(Keys.IdLength);
        b.Property(a => a.UserId).HasMaxLength(Keys.IdLength);
        b.HasOne<Broker>().WithMany().HasForeignKey(a => a.BrokerId).OnDelete(DeleteBehavior.SetNull);
        b.HasOne<User>().WithMany().HasForeignKey(a => a.UserId).OnDelete(DeleteBehavior.SetNull);
    }
}

internal sealed class InviteCodeConfiguration : IEntityTypeConfiguration<InviteCode>
{
    public void Configure(EntityTypeBuilder<InviteCode> b)
    {
        b.ToTable("InviteCodes");
        b.HasStringKey();
        b.Property(i => i.Code).HasMaxLength(40);
        b.HasIndex(i => i.Code).IsUnique();
        b.Ignore(i => i.IsAvailable);
    }
}

internal sealed class RouletteDayConfiguration : IEntityTypeConfiguration<RouletteDay>
{
    public void Configure(EntityTypeBuilder<RouletteDay> b)
    {
        b.ToTable("RouletteDays");
        b.HasStringKey();
        b.HasIndex(r => r.Date).IsUnique();
        b.Ignore(r => r.BrokerIds);

        b.OwnsMany(r => r.Brokers, slot =>
        {
            slot.ToTable("RouletteDayBrokers");
            slot.WithOwner().HasForeignKey("RouletteDayId");
            slot.Property<string>("RouletteDayId").HasMaxLength(Keys.IdLength);
            slot.Property(x => x.BrokerId).HasMaxLength(Keys.IdLength);
            slot.HasKey("RouletteDayId", nameof(Domain.ValueObjects.BrokerSlot.BrokerId));
            slot.HasOne<Broker>().WithMany().HasForeignKey(x => x.BrokerId).OnDelete(DeleteBehavior.Restrict);
        });
    }
}

internal sealed class MetaAdsSettingsConfiguration : IEntityTypeConfiguration<MetaAdsSettings>
{
    public void Configure(EntityTypeBuilder<MetaAdsSettings> b)
    {
        b.ToTable("MetaAdsSettings");
        b.HasStringKey();
        b.Property(s => s.WebhookCallbackUrl).HasMaxLength(500);

        b.OwnsOne(s => s.LastSync, l =>
        {
            l.WithOwner().HasForeignKey("Id");
            l.Property<string>("Id").HasMaxLength(Keys.IdLength);
            l.Property(x => x.At).HasColumnName("LastSyncAt");
            l.Property(x => x.Mode).HasColumnName("LastSyncMode");
            l.Property(x => x.Provider).HasColumnName("LastSyncProvider");
            l.Property(x => x.Imported).HasColumnName("LastSyncImported");
            l.Property(x => x.Duplicated).HasColumnName("LastSyncDuplicated");
            l.Property(x => x.Errors).HasColumnName("LastSyncErrors");
        });

        b.OwnsMany(s => s.ExtraTabs, t =>
        {
            t.ToTable("MetaAdsExtraTabs");
            t.WithOwner().HasForeignKey("MetaAdsSettingsId");
            t.Property<string>("MetaAdsSettingsId").HasMaxLength(Keys.IdLength);
            t.Property<int>("Id").ValueGeneratedOnAdd();
            t.HasKey("Id");
        });

        b.OwnsMany(s => s.CampaignRegions, r =>
        {
            r.ToTable("MetaAdsCampaignRegions");
            r.WithOwner().HasForeignKey("MetaAdsSettingsId");
            r.Property<string>("MetaAdsSettingsId").HasMaxLength(Keys.IdLength);
            r.Property<int>("Id").ValueGeneratedOnAdd();
            r.HasKey("Id");
            r.Property(x => x.Code).HasMaxLength(60);
        });
    }
}
