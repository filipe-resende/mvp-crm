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
        // Entradas da simulação e cenários: objetos de valor gravados como JSON (lidos sempre junto com a proposta).
        b.Property(p => p.Simulation).HasJsonConversion();
        b.Property(p => p.Scenarios).HasJsonConversion().HasDefaultValue(new List<ProposalScenario>());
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

internal sealed class ProposalImageConfiguration : IEntityTypeConfiguration<ProposalImage>
{
    public void Configure(EntityTypeBuilder<ProposalImage> b)
    {
        // Tabela própria para a listagem não carregar as imagens (data URLs de centenas de KB).
        b.ToTable("ProposalImages");
        b.HasStringKey();
        b.Property(i => i.ProposalId).HasMaxLength(Keys.IdLength);
        b.Property(i => i.FileName).HasMaxLength(200);
        b.Property(i => i.DataUrl).HasMaxLength(ProposalImage.MaxDataUrlLength); // acima de 4000 vira nvarchar(max)
        b.HasOne<Proposal>().WithMany().HasForeignKey(i => i.ProposalId).OnDelete(DeleteBehavior.Cascade);
        b.HasIndex(i => new { i.ProposalId, i.Position });
    }
}

internal sealed class CaixaSettingsConfiguration : IEntityTypeConfiguration<CaixaSettings>
{
    public void Configure(EntityTypeBuilder<CaixaSettings> b)
    {
        b.ToTable("CaixaSettings");
        b.HasStringKey();
        foreach (var name in new[]
                 {
                     nameof(CaixaSettings.PricePercent), nameof(CaixaSettings.SacPercent),
                     nameof(CaixaSettings.SbpeAnnualRate), nameof(CaixaSettings.ConstructionMonthlyRate),
                     nameof(CaixaSettings.PostConstructionMonthlyRate), nameof(CaixaSettings.DefaultFinancedPercent),
                     nameof(CaixaSettings.MaxIncomeCommitment),
                 })
            b.Property(name).HasPrecision(7, 4);
        b.Property(s => s.McmvBands).HasJsonConversion();
    }
}
