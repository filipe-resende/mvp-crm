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
        b.Property(i => i.ManagerId).HasMaxLength(Keys.IdLength);
        b.Property(i => i.BrokerId).HasMaxLength(Keys.IdLength);
        b.HasOne<Broker>().WithMany().HasForeignKey(i => i.BrokerId).OnDelete(DeleteBehavior.SetNull);
        // Registro do processamento (console da sincronização), gravado como JSON.
        b.Property(i => i.Log).HasJsonConversion().HasMaxLength(-1);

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
        // Equipe do corretor. Sem ação em cascata (auto-relação): excluir gerente com equipe é barrado na aplicação.
        b.Property(a => a.ManagerId).HasMaxLength(Keys.IdLength);
        b.HasOne<Account>().WithMany().HasForeignKey(a => a.ManagerId).OnDelete(DeleteBehavior.NoAction);
        b.HasIndex(a => a.UserId).IsUnique().HasFilter("[UserId] IS NOT NULL");
        b.Ignore(a => a.TeamId);
        b.Ignore(a => a.SeesAllTeams);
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
        // Uma roleta por data e equipe.
        b.Property(r => r.ManagerId).HasMaxLength(Keys.IdLength);
        b.HasIndex(r => new { r.Date, r.ManagerId }).IsUnique();
        b.HasOne<Account>().WithMany().HasForeignKey(r => r.ManagerId).OnDelete(DeleteBehavior.NoAction);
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
        b.Property(s => s.DriveCheckMessage).HasMaxLength(500);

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

/// <summary>Planilhas compartilhadas com a service account (Id = ID do arquivo no Drive).</summary>
internal sealed class ReceivedSheetConfiguration : IEntityTypeConfiguration<ReceivedSheet>
{
    public void Configure(EntityTypeBuilder<ReceivedSheet> b)
    {
        b.ToTable("ReceivedSheets");
        b.HasStringKey();
        b.Property(s => s.Title).HasMaxLength(300);
        b.Property(s => s.SharedByEmail).HasMaxLength(256);
        b.Property(s => s.SharedByName).HasMaxLength(200);
        b.Property(s => s.Status).HasMaxLength(20);
        b.Property(s => s.ManagerId).HasMaxLength(Keys.IdLength);
        b.Property(s => s.Note).HasMaxLength(500);
        b.HasIndex(s => s.Status);
    }
}

/// <summary>Planilhas lidas pela sincronização (Id = ID da planilha no Google), várias por equipe.</summary>
internal sealed class LeadSheetConfiguration : IEntityTypeConfiguration<LeadSheet>
{
    public void Configure(EntityTypeBuilder<LeadSheet> b)
    {
        b.ToTable("LeadSheets");
        b.Property(s => s.Id).HasMaxLength(100);
        b.HasKey(s => s.Id);
        b.Property(s => s.ManagerId).HasMaxLength(Keys.IdLength);
        b.Property(s => s.Title).HasMaxLength(300);
        b.Property(s => s.AddedBy).HasMaxLength(20);
        b.HasOne<Account>().WithMany().HasForeignKey(s => s.ManagerId).OnDelete(DeleteBehavior.Cascade);
        b.HasIndex(s => s.ManagerId);

        b.OwnsOne(s => s.LastSync, l =>
        {
            l.WithOwner().HasForeignKey("Id");
            l.Property<string>("Id").HasMaxLength(100);
            l.Property(x => x.At).HasColumnName("LastSyncAt");
            l.Property(x => x.Mode).HasColumnName("LastSyncMode").HasMaxLength(60);
            l.Property(x => x.Provider).HasColumnName("LastSyncProvider").HasMaxLength(60);
            l.Property(x => x.Imported).HasColumnName("LastSyncImported");
            l.Property(x => x.Duplicated).HasColumnName("LastSyncDuplicated");
            l.Property(x => x.Errors).HasColumnName("LastSyncErrors");
            l.Property(x => x.Message).HasColumnName("LastSyncMessage").HasMaxLength(500);
        });
    }
}

/// <summary>Planilha de cada equipe: Id = id da conta do gerente.</summary>
internal sealed class TeamSheetConfiguration : IEntityTypeConfiguration<TeamSheet>
{
    public void Configure(EntityTypeBuilder<TeamSheet> b)
    {
        b.ToTable("TeamSheets");
        b.HasStringKey();
        b.Property(s => s.SheetId).HasMaxLength(100);
        b.Property(s => s.MainTab).HasMaxLength(100);
        b.HasOne<Account>().WithOne().HasForeignKey<TeamSheet>(s => s.Id).OnDelete(DeleteBehavior.Cascade);

        b.OwnsOne(s => s.LastSync, l =>
        {
            l.WithOwner().HasForeignKey("Id");
            l.Property<string>("Id").HasMaxLength(Keys.IdLength);
            l.Property(x => x.At).HasColumnName("LastSyncAt");
            l.Property(x => x.Mode).HasColumnName("LastSyncMode").HasMaxLength(60);
            l.Property(x => x.Provider).HasColumnName("LastSyncProvider").HasMaxLength(60);
            l.Property(x => x.Imported).HasColumnName("LastSyncImported");
            l.Property(x => x.Duplicated).HasColumnName("LastSyncDuplicated");
            l.Property(x => x.Errors).HasColumnName("LastSyncErrors");
            l.Property(x => x.Message).HasColumnName("LastSyncMessage").HasMaxLength(500);
        });

        b.OwnsMany(s => s.ExtraTabs, t =>
        {
            t.ToTable("TeamSheetTabs");
            t.WithOwner().HasForeignKey("TeamSheetId");
            t.Property<string>("TeamSheetId").HasMaxLength(Keys.IdLength);
            t.Property<int>("Id").ValueGeneratedOnAdd();
            t.HasKey("Id");
            t.Property(x => x.Name).HasMaxLength(100);
        });
    }
}

internal sealed class DeletedSheetLeadConfiguration : IEntityTypeConfiguration<DeletedSheetLead>
{
    public void Configure(EntityTypeBuilder<DeletedSheetLead> b)
    {
        b.ToTable("DeletedSheetLeads");
        b.HasStringKey();
        b.Property(d => d.SheetId).HasMaxLength(100);
        b.Property(d => d.ExternalId).HasMaxLength(100);
        b.Property(d => d.PhoneDigits).HasMaxLength(20);
        b.Property(d => d.Email).HasMaxLength(254);
        b.HasOne<LeadSheet>().WithMany().HasForeignKey(d => d.SheetId).OnDelete(DeleteBehavior.Cascade);
        b.HasIndex(d => d.SheetId);
    }
}
