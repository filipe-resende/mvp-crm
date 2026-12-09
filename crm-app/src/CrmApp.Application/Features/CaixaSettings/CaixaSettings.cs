using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Entities;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.CaixaSettings;

public sealed record McmvBandDto(string Name, decimal MaxIncome, decimal PropertyCeiling, decimal? MaxFinancing,
    decimal AnnualRate, int MaxTermMonths);

/// <summary>Parâmetros Caixa usados pelo montador de propostas (percentuais e taxas em %).</summary>
public sealed record CaixaSettingsDto(decimal PricePercent, decimal SacPercent, decimal SbpeAnnualRate,
    int SbpeMaxTermMonths, decimal ConstructionMonthlyRate, decimal PostConstructionMonthlyRate,
    decimal DefaultFinancedPercent, decimal MaxIncomeCommitment, IReadOnlyList<McmvBandDto> McmvBands,
    DateTimeOffset UpdatedAt);

internal static class CaixaSettingsMapping
{
    public static CaixaSettingsDto ToDto(this Domain.Entities.CaixaSettings s) => new(s.PricePercent, s.SacPercent,
        s.SbpeAnnualRate, s.SbpeMaxTermMonths, s.ConstructionMonthlyRate, s.PostConstructionMonthlyRate,
        s.DefaultFinancedPercent, s.MaxIncomeCommitment,
        s.McmvBands.Select(b => new McmvBandDto(b.Name, b.MaxIncome, b.PropertyCeiling, b.MaxFinancing, b.AnnualRate,
            b.MaxTermMonths)).ToList(), s.UpdatedAt);
}

public sealed record GetCaixaSettingsQuery : IQuery<CaixaSettingsDto>;

/// <summary>PUT: substitui todos os parâmetros (a tela edita o conjunto inteiro, com as faixas do MCMV).</summary>
public sealed record UpdateCaixaSettingsCommand(decimal PricePercent, decimal SacPercent, decimal SbpeAnnualRate,
    int SbpeMaxTermMonths, decimal ConstructionMonthlyRate, decimal PostConstructionMonthlyRate,
    decimal DefaultFinancedPercent, decimal MaxIncomeCommitment, IReadOnlyList<McmvBandDto> McmvBands)
    : ICommand<CaixaSettingsDto>;

internal sealed class GetCaixaSettingsQueryHandler(IReadDbContext db) : IQueryHandler<GetCaixaSettingsQuery, CaixaSettingsDto>
{
    public async Task<CaixaSettingsDto> Handle(GetCaixaSettingsQuery query, CancellationToken cancellationToken) =>
        (await db.Query<Domain.Entities.CaixaSettings>()
             .FirstOrDefaultAsync(s => s.Id == Domain.Entities.CaixaSettings.SingletonId, cancellationToken)
         ?? throw new NotFoundException(nameof(Domain.Entities.CaixaSettings), Domain.Entities.CaixaSettings.SingletonId)).ToDto();
}

internal sealed class UpdateCaixaSettingsCommandValidator : AbstractValidator<UpdateCaixaSettingsCommand>
{
    public UpdateCaixaSettingsCommandValidator()
    {
        RuleFor(x => x.McmvBands).NotEmpty().WithMessage("Cadastre ao menos uma faixa do MCMV.")
            .Must(b => b.Count <= 10).WithMessage("Cadastre no máximo 10 faixas do MCMV.");
        RuleForEach(x => x.McmvBands).ChildRules(band => band.RuleFor(b => b.Name).NotEmpty().MaximumLength(80));
    }
}

internal sealed class UpdateCaixaSettingsCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock, ICurrentAccess currentAccess)
    : ICommandHandler<UpdateCaixaSettingsCommand, CaixaSettingsDto>
{
    public async Task<CaixaSettingsDto> Handle(UpdateCaixaSettingsCommand c, CancellationToken cancellationToken)
    {
        // Parâmetros Caixa são da gerência: o corretor só usa.
        (await currentAccess.GetAsync(cancellationToken)).EnsureManagement();
        var settings = await unitOfWork.GetRequiredAsync<Domain.Entities.CaixaSettings>(
            Domain.Entities.CaixaSettings.SingletonId, cancellationToken);
        settings.Update(new CaixaSettingsData(c.PricePercent, c.SacPercent, c.SbpeAnnualRate, c.SbpeMaxTermMonths,
            c.ConstructionMonthlyRate, c.PostConstructionMonthlyRate, c.DefaultFinancedPercent, c.MaxIncomeCommitment,
            c.McmvBands.Select(b => new McmvBand(b.Name, b.MaxIncome, b.PropertyCeiling, b.MaxFinancing, b.AnnualRate,
                b.MaxTermMonths)).ToList()), clock.GetLocalNow());
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return settings.ToDto();
    }
}
