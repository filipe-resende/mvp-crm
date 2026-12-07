using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace CrmApp.Infrastructure.Persistence.Configurations;

internal sealed class StandConfiguration : IEntityTypeConfiguration<Stand>
{
    public void Configure(EntityTypeBuilder<Stand> b)
    {
        b.ToTable("Stands");
        b.HasStringKey();
        b.HasIndex(s => s.Name).IsUnique();
    }
}

internal sealed class AppointmentConfiguration : IEntityTypeConfiguration<Appointment>
{
    public void Configure(EntityTypeBuilder<Appointment> b)
    {
        b.ToTable("Appointments");
        b.HasStringKey();
        b.Ignore(a => a.EndsAt);
        b.Ignore(a => a.BlocksSchedule);

        b.Property(a => a.Kind).HasMaxLength(20);
        b.Property(a => a.Status).HasMaxLength(20);
        b.Property(a => a.Notes).HasMaxLength(2000);
        foreach (var fk in new[] { nameof(Appointment.StandId), nameof(Appointment.LeadId), nameof(Appointment.BrokerId) })
            b.Property(fk).HasMaxLength(Keys.IdLength);

        // Lista curta de inteiros (ex.: [60,30,5,0]) guardada como JSON em uma coluna.
        b.PrimitiveCollection(a => a.AlertMinutes).HasMaxLength(100);

        b.HasOne<Stand>().WithMany().HasForeignKey(a => a.StandId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<Lead>().WithMany().HasForeignKey(a => a.LeadId).OnDelete(DeleteBehavior.Cascade);
        b.HasOne<Broker>().WithMany().HasForeignKey(a => a.BrokerId).OnDelete(DeleteBehavior.SetNull);

        b.HasIndex(a => a.ScheduledAt);
        b.HasIndex(a => new { a.BrokerId, a.ScheduledAt });
    }
}
