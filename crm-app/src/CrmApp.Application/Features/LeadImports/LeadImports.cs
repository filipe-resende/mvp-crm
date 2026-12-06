using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.LeadImports;

public sealed record LeadImportSummaryDto(int Created, int Duplicated, int Invalid);

public sealed record LeadImportDto(string Id, string Source, string Status, string? FileName, long? FileSize,
    string? Content, string RequestedBy, DateTimeOffset RequestedAt, LeadImportSummaryDto? Summary);

internal static class LeadImportMapping
{
    public static LeadImportDto ToDto(this LeadImport i) => new(i.Id, i.Source, i.Status, i.FileName, i.FileSize,
        i.Content, i.RequestedBy, i.RequestedAt,
        i.Summary is null ? null : new LeadImportSummaryDto(i.Summary.Created, i.Summary.Duplicated, i.Summary.Invalid));
}

public sealed record GetLeadImportsQuery : IQuery<IReadOnlyList<LeadImportDto>>;

/// <summary>Registra uma solicitação de importação com status "pendente".</summary>
public sealed record CreateLeadImportCommand(string Source, string? FileName, long? FileSize, string? Content,
    string RequestedBy, DateTimeOffset? RequestedAt) : ICommand<LeadImportDto>;

internal sealed class GetLeadImportsQueryHandler(IReadDbContext db) : IQueryHandler<GetLeadImportsQuery, IReadOnlyList<LeadImportDto>>
{
    public async Task<IReadOnlyList<LeadImportDto>> Handle(GetLeadImportsQuery query, CancellationToken cancellationToken) =>
        (await db.Query<LeadImport>().OrderByDescending(i => i.RequestedAt).ToListAsync(cancellationToken))
        .Select(i => i.ToDto()).ToList();
}

internal sealed class CreateLeadImportCommandValidator : AbstractValidator<CreateLeadImportCommand>
{
    private const long MaxFileSize = 10 * 1024 * 1024;

    public CreateLeadImportCommandValidator()
    {
        RuleFor(x => x.Source).In(Catalogs.LeadImportSources);
        RuleFor(x => x.RequestedBy).NotEmpty().MaximumLength(200);
        RuleFor(x => x.FileName).NotEmpty().When(x => x.Source == "planilha")
            .WithMessage("Informe o arquivo da planilha.");
        RuleFor(x => x.FileName).Must(n => n!.EndsWith(".xlsx", StringComparison.OrdinalIgnoreCase) ||
                                           n.EndsWith(".csv", StringComparison.OrdinalIgnoreCase))
            .When(x => x.Source == "planilha" && !string.IsNullOrEmpty(x.FileName))
            .WithMessage("A planilha deve ser .xlsx ou .csv.");
        RuleFor(x => x.FileSize).LessThanOrEqualTo(MaxFileSize).WithMessage("O arquivo deve ter até 10 MB.");
        RuleFor(x => x.Content).NotEmpty().When(x => x.Source == "texto")
            .WithMessage("Cole o texto do WhatsApp.");
    }
}

internal sealed class CreateLeadImportCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock)
    : ICommandHandler<CreateLeadImportCommand, LeadImportDto>
{
    public async Task<LeadImportDto> Handle(CreateLeadImportCommand c, CancellationToken cancellationToken)
    {
        var import = LeadImport.Request(c.Source, c.FileName, c.FileSize, c.Content, c.RequestedBy,
            c.RequestedAt ?? clock.GetLocalNow());
        unitOfWork.Repository<LeadImport>().Add(import);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return import.ToDto();
    }
}
