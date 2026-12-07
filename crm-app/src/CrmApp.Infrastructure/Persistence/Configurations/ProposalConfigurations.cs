using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace CrmApp.Infrastructure.Persistence.Configurations;

internal sealed class ProposalConfiguration : IEntityTypeConfiguration<Proposal>
{
    public void Configure(EntityTypeBuilder<Proposal> b)
    {
        b.ToTable("Proposals");
        b.HasStringKey();

        b.Property(p => p.Table).HasMaxLength(20);
        b.Property(p => p.Status).HasMaxLength(20);
        b.Property(p => p.Unit).HasMaxLength(100);
        b.Property(p => p.ParkingSpaces).HasMaxLength(100);
        b.Property(p => p.ClientPhone).HasMaxLength(30);
        b.Property(p => p.Notes).HasMaxLength(2000);
        foreach (var fk in new[] { nameof(Proposal.LaunchId), nameof(Proposal.LeadId), nameof(Proposal.BrokerId) })
            b.Property(fk).HasMaxLength(Keys.IdLength);

        // Lançamento com propostas não pode ser excluído (a API devolve 409 antes de chegar ao banco).
        b.HasOne<Launch>().WithMany().HasForeignKey(p => p.LaunchId).OnDelete(DeleteBehavior.Restrict);
        // Como na agenda, excluir o lead exclui as suas propostas.
        b.HasOne<Lead>().WithMany().HasForeignKey(p => p.LeadId).OnDelete(DeleteBehavior.Cascade);
        b.HasOne<Broker>().WithMany().HasForeignKey(p => p.BrokerId).OnDelete(DeleteBehavior.Restrict);

        b.HasIndex(p => p.CreatedAt);
        b.HasIndex(p => new { p.BrokerId, p.CreatedAt });
        b.HasIndex(p => p.Table);
    }
}
