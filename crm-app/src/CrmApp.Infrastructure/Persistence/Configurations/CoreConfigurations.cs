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

/// <summary>
/// Grava um objeto de valor (record, lista de records) como JSON em uma coluna <c>nvarchar(max)</c>. O comparador
/// usa o próprio JSON, então trocar o objeto (ou a lista) inteiro é detectado como alteração.
/// </summary>
internal static class JsonColumn
{
    private static readonly System.Text.Json.JsonSerializerOptions Options = new(System.Text.Json.JsonSerializerDefaults.Web);

    public static PropertyBuilder<T> HasJsonConversion<T>(this PropertyBuilder<T> property)
    {
        var comparer = new Microsoft.EntityFrameworkCore.ChangeTracking.ValueComparer<T>(
            (a, b) => Serialize(a) == Serialize(b),
            v => Serialize(v).GetHashCode(),
            v => Deserialize<T>(Serialize(v)));
        property.HasConversion(v => Serialize(v), v => Deserialize<T>(v), comparer);
        return property;
    }

    private static string Serialize<T>(T value) => System.Text.Json.JsonSerializer.Serialize(value, Options);

    private static T Deserialize<T>(string json) => System.Text.Json.JsonSerializer.Deserialize<T>(json, Options)!;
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
        b.Property(u => u.SecurityStamp).HasMaxLength(64).IsRequired();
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
        b.Property(l => l.Notes).HasMaxLength(Lead.MaxNotesLength);
        b.Property(l => l.ExternalId).HasMaxLength(100);
        b.Property(l => l.ReturnedFromBrokerId).HasMaxLength(Keys.IdLength);
        b.Property(l => l.ForwardedByBrokerId).HasMaxLength(Keys.IdLength);
        b.Property(l => l.OfferedToBrokerId).HasMaxLength(Keys.IdLength);
        b.Property(l => l.SourceSheetId).HasMaxLength(100);

        b.HasOne<Stage>().WithMany().HasForeignKey(l => l.StageId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<Origin>().WithMany().HasForeignKey(l => l.OriginId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<Typology>().WithMany().HasForeignKey(l => l.TypologyId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<IncomeRange>().WithMany().HasForeignKey(l => l.IncomeRangeId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<SourcePage>().WithMany().HasForeignKey(l => l.SourcePageId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<Broker>().WithMany().HasForeignKey(l => l.BrokerId).OnDelete(DeleteBehavior.SetNull);

        b.HasIndex(l => l.PrimaryPhone);
        b.HasIndex(l => l.CreatedAt);
        b.HasIndex(l => l.SourceSheetId).HasFilter("[SourceSheetId] IS NOT NULL");
        // Mesmo lead do Meta nunca importado duas vezes (também protege duas instâncias sincronizando ao mesmo tempo).
        b.HasIndex(l => l.ExternalId).IsUnique().HasFilter("[ExternalId] IS NOT NULL");
        // Equipe dona do lead (conta do gerente).
        b.Property(l => l.ManagerId).HasMaxLength(Keys.IdLength);
        b.HasOne<Account>().WithMany().HasForeignKey(l => l.ManagerId).OnDelete(DeleteBehavior.NoAction);
        b.HasIndex(l => new { l.ManagerId, l.StageId });
        // Fila do Encaminhar e prazo para agendar (6 dias).
        b.HasIndex(l => new { l.StageId, l.BrokerId, l.AssignedAt });
        // Ofertas abertas da roleta (alerta do corretor e expiração a cada ciclo).
        b.HasIndex(l => l.OfferedToBrokerId).HasFilter("[OfferedToBrokerId] IS NOT NULL");
    }
}
