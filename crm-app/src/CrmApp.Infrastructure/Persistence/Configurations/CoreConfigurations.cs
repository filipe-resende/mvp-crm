using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace CrmApp.Infrastructure.Persistence.Configurations;

internal static class Keys
{
    public const int IdLength = 64;

    public static void HasStringKey<T>(this EntityTypeBuilder<T> builder) where T : Domain.Common.Entity
    {
        builder.HasKey(e => e.Id);
        builder.Property(e => e.Id).HasMaxLength(IdLength).ValueGeneratedNever();
    }
}

internal sealed class UserConfiguration : IEntityTypeConfiguration<User>
{
    public void Configure(EntityTypeBuilder<User> b)
    {
        b.ToTable("Users");
        b.HasStringKey();
        b.Property(u => u.Email).HasMaxLength(254).IsRequired();
        b.HasIndex(u => u.Email).IsUnique();
        b.Property(u => u.PasswordHash).HasMaxLength(512).IsRequired();
        b.Property(u => u.Role).HasMaxLength(60);
        b.Property(u => u.Phone).HasMaxLength(30);
        b.Property(u => u.Creci).HasMaxLength(40);
    }
}

internal sealed class StageConfiguration : IEntityTypeConfiguration<Stage>
{
    public void Configure(EntityTypeBuilder<Stage> b)
    {
        b.ToTable("Stages");
        b.HasStringKey();
        b.Property(s => s.Tone).HasMaxLength(40);
        b.HasIndex(s => s.Order).IsUnique();
    }
}

internal sealed class BrokerConfiguration : IEntityTypeConfiguration<Broker>
{
    public void Configure(EntityTypeBuilder<Broker> b)
    {
        b.ToTable("Brokers");
        b.HasStringKey();
        b.Property(x => x.ShortName).HasMaxLength(60);
    }
}

internal sealed class OriginConfiguration : IEntityTypeConfiguration<Origin>
{
    public void Configure(EntityTypeBuilder<Origin> b)
    {
        b.ToTable("Origins");
        b.HasStringKey();
    }
}

internal sealed class SourcePageConfiguration : IEntityTypeConfiguration<SourcePage>
{
    public void Configure(EntityTypeBuilder<SourcePage> b)
    {
        b.ToTable("SourcePages");
        b.HasStringKey();
    }
}

internal sealed class IncomeRangeConfiguration : IEntityTypeConfiguration<IncomeRange>
{
    public void Configure(EntityTypeBuilder<IncomeRange> b)
    {
        b.ToTable("IncomeRanges");
        b.HasStringKey();
        b.Property(x => x.Tone).HasMaxLength(40);
    }
}

internal sealed class TypologyConfiguration : IEntityTypeConfiguration<Typology>
{
    public void Configure(EntityTypeBuilder<Typology> b)
    {
        b.ToTable("Typologies");
        b.HasStringKey();
    }
}

internal sealed class OriginVariantConfiguration : IEntityTypeConfiguration<OriginVariant>
{
    public void Configure(EntityTypeBuilder<OriginVariant> b)
    {
        b.ToTable("OriginVariants");
        b.HasStringKey();
        b.Property(x => x.SuggestedOriginId).HasMaxLength(Keys.IdLength);
        b.HasOne<Origin>().WithMany().HasForeignKey(x => x.SuggestedOriginId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class LeadConfiguration : IEntityTypeConfiguration<Lead>
{
    public void Configure(EntityTypeBuilder<Lead> b)
    {
        b.ToTable("Leads");
        b.HasStringKey();
        foreach (var fk in new[] { nameof(Lead.StageId), nameof(Lead.TypologyId), nameof(Lead.IncomeRangeId),
                     nameof(Lead.OriginId), nameof(Lead.SourcePageId), nameof(Lead.BrokerId) })
            b.Property(fk).HasMaxLength(Keys.IdLength);

        b.Property(l => l.Temperature).HasMaxLength(20);
        b.Property(l => l.Awareness).HasMaxLength(10);
        b.Property(l => l.PrimaryPhone).HasMaxLength(30);
        b.Property(l => l.SecondaryPhone).HasMaxLength(30);
        b.Property(l => l.Email).HasMaxLength(254);
        b.Property(l => l.Purpose).HasMaxLength(30);
        b.Property(l => l.Timeframe).HasMaxLength(30);
        b.Property(l => l.PaymentMethod).HasMaxLength(30);
        b.Property(l => l.Notes).HasMaxLength(4000);

        b.HasOne<Stage>().WithMany().HasForeignKey(l => l.StageId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<Origin>().WithMany().HasForeignKey(l => l.OriginId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<Typology>().WithMany().HasForeignKey(l => l.TypologyId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<IncomeRange>().WithMany().HasForeignKey(l => l.IncomeRangeId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<SourcePage>().WithMany().HasForeignKey(l => l.SourcePageId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<Broker>().WithMany().HasForeignKey(l => l.BrokerId).OnDelete(DeleteBehavior.SetNull);

        b.HasIndex(l => l.PrimaryPhone);
        b.HasIndex(l => l.CreatedAt);
    }
}
