using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace CrmApp.Infrastructure.Persistence.Configurations;

internal sealed class LaunchConfiguration : IEntityTypeConfiguration<Launch>
{
    public void Configure(EntityTypeBuilder<Launch> b)
    {
        b.ToTable("Launches");
        b.HasStringKey();

        b.Property(l => l.Status).HasMaxLength(20);
        b.Property(l => l.Neighborhood).HasMaxLength(120);
        b.Property(l => l.City).HasMaxLength(120);
        b.Property(l => l.State).HasMaxLength(2).IsFixedLength();
        b.Property(l => l.Address).HasMaxLength(300);
        b.Property(l => l.DeliveryForecast).HasMaxLength(60);
        b.Property(l => l.Description).HasMaxLength(4000);
        b.Property(l => l.CoverImageUrl).HasMaxLength(1000);

        // Listas curtas de textos (lazer, diferenciais) guardadas como JSON em uma coluna.
        b.PrimitiveCollection(l => l.Amenities).HasMaxLength(2000);
        b.PrimitiveCollection(l => l.Differentials).HasMaxLength(2000);

        b.HasIndex(l => l.Name).IsUnique();
        b.HasIndex(l => l.Status);
    }
}

internal sealed class LaunchUnitConfiguration : IEntityTypeConfiguration<LaunchUnit>
{
    public void Configure(EntityTypeBuilder<LaunchUnit> b)
    {
        b.ToTable("LaunchUnits");
        b.HasStringKey();

        b.Property(u => u.LaunchId).HasMaxLength(Keys.IdLength);
        b.Property(u => u.Code).HasMaxLength(30);
        b.Property(u => u.Status).HasMaxLength(20);

        b.HasOne<Launch>().WithMany().HasForeignKey(u => u.LaunchId).OnDelete(DeleteBehavior.Cascade);

        b.HasIndex(u => new { u.LaunchId, u.Code }).IsUnique();
        b.HasIndex(u => new { u.LaunchId, u.Status });
    }
}
