using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace CrmApp.Infrastructure.Persistence.Configurations;

internal sealed class GoalConfiguration : IEntityTypeConfiguration<Goal>
{
    public void Configure(EntityTypeBuilder<Goal> b)
    {
        b.ToTable("Goals");
        b.HasStringKey();
        b.Property(g => g.Month).HasMaxLength(7).IsFixedLength();
        b.Property(g => g.Scope).HasMaxLength(20);
        b.Property(g => g.UserId).HasMaxLength(Keys.IdLength);
        b.HasOne<User>().WithMany().HasForeignKey(g => g.UserId).OnDelete(DeleteBehavior.Cascade);

        // Uma meta de equipe por mês e uma individual por usuário/mês. Sem filtro: no SQL Server o NULL do
        // UserId (meta da equipe) também conta para a unicidade.
        b.HasIndex(g => new { g.Month, g.Scope, g.UserId }).IsUnique().HasFilter(null);
    }
}
