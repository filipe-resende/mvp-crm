using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Abstractions.Services;
using CrmApp.Application.Common;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.LeadImports;

public sealed record LeadImportSummaryDto(int Created, int Duplicated, int Invalid);

public sealed record LeadImportDto(string Id, string Source, string Status, string? FileName, long? FileSize,
    string? Content, string RequestedBy, DateTimeOffset RequestedAt, LeadImportSummaryDto? Summary, string? ManagerId);

internal static class LeadImportMapping
{
    public static LeadImportDto ToDto(this LeadImport i) => new(i.Id, i.Source, i.Status, i.FileName, i.FileSize,
        i.Content, i.RequestedBy, i.RequestedAt,
        i.Summary is null ? null : new LeadImportSummaryDto(i.Summary.Created, i.Summary.Duplicated, i.Summary.Invalid),
        i.ManagerId);
}

/// <summary>Importações da equipe do usuário (quem vê todas as equipes recebe todas).</summary>
public sealed record GetLeadImportsQuery : IQuery<IReadOnlyList<LeadImportDto>>;

/// <summary>Registra uma solicitação de importação com status "pendente".</summary>
public sealed record CreateLeadImportCommand(string Source, string? FileName, long? FileSize, string? Content,
    string RequestedBy, DateTimeOffset? RequestedAt, string? ManagerId = null) : ICommand<LeadImportDto>;

internal sealed class GetLeadImportsQueryHandler(IReadDbContext db, ICurrentAccess currentAccess)
    : IQueryHandler<GetLeadImportsQuery, IReadOnlyList<LeadImportDto>>
{
    public async Task<IReadOnlyList<LeadImportDto>> Handle(GetLeadImportsQuery query, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var imports = db.Query<LeadImport>();
        if (!access.SeesAllTeams) imports = imports.Where(i => i.ManagerId == access.TeamId);
        return (await imports.OrderByDescending(i => i.RequestedAt).ToListAsync(cancellationToken))
            .Select(i => i.ToDto()).ToList();
    }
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

internal sealed class CreateLeadImportCommandHandler(IUnitOfWork unitOfWork, TimeProvider clock, IMetaAdsSyncSignal syncSignal,
    ICurrentAccess currentAccess)
    : ICommandHandler<CreateLeadImportCommand, LeadImportDto>
{
    public async Task<LeadImportDto> Handle(CreateLeadImportCommand c, CancellationToken cancellationToken)
    {
        // A sincronização do Meta Ads lê a planilha de uma equipe: o pedido precisa dizer qual.
        var access = await currentAccess.GetAsync(cancellationToken);
        var team = c.Source == "meta-ads" ? access.RequireTeam(c.ManagerId) : access.ResolveTeam(c.ManagerId);
        var import = LeadImport.Request(c.Source, c.FileName, c.FileSize, c.Content, c.RequestedBy,
            c.RequestedAt ?? clock.GetLocalNow(), team);
        unitOfWork.Repository<LeadImport>().Add(import);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        // "Sincronizar Planilha Agora": acorda o serviço de sincronização em vez de esperar o próximo ciclo.
        if (import.Source == "meta-ads") syncSignal.Request();
        return import.ToDto();
    }
}
