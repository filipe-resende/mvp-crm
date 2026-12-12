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
    string? Content, string RequestedBy, DateTimeOffset RequestedAt, LeadImportSummaryDto? Summary, string? ManagerId,
    string? BrokerId, IReadOnlyList<ImportLogEntryDto> Log);

/// <summary>Linha do registro do processamento: <c>level</c> = info, sucesso, aviso ou erro.</summary>
public sealed record ImportLogEntryDto(string Level, string Text);

internal static class LeadImportMapping
{
    public static LeadImportDto ToDto(this LeadImport i) => new(i.Id, i.Source, i.Status, i.FileName, i.FileSize,
        i.Content, i.RequestedBy, i.RequestedAt,
        i.Summary is null ? null : new LeadImportSummaryDto(i.Summary.Created, i.Summary.Duplicated, i.Summary.Invalid),
        i.ManagerId, i.BrokerId, i.Log.Select(e => new ImportLogEntryDto(e.Level, e.Text)).ToList());
}

/// <summary>Importações da equipe do usuário (quem vê todas as equipes recebe todas; o corretor, só as que ele pediu).</summary>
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
        return (await Visible(db.Query<LeadImport>(), access).OrderByDescending(i => i.RequestedAt).ToListAsync(cancellationToken))
            .Select(i => i.ToDto()).ToList();
    }

    /// <summary>O corretor vê só as que ele pediu; o gerente, as da equipe; quem vê todas as equipes, todas.</summary>
    internal static IQueryable<LeadImport> Visible(IQueryable<LeadImport> imports, AccessContext access) =>
        access.IsBroker
            ? imports.Where(i => i.BrokerId != null && i.BrokerId == access.BrokerId)
            : access.SeesAllTeams ? imports : imports.Where(i => i.ManagerId == access.TeamId);
}

/// <summary>Uma importação (a tela acompanha o andamento e o registro da sincronização por aqui).</summary>
public sealed record GetLeadImportQuery(string Id) : IQuery<LeadImportDto>;

internal sealed class GetLeadImportQueryHandler(IReadDbContext db, ICurrentAccess currentAccess)
    : IQueryHandler<GetLeadImportQuery, LeadImportDto>
{
    public async Task<LeadImportDto> Handle(GetLeadImportQuery query, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var import = await GetLeadImportsQueryHandler.Visible(db.Query<LeadImport>(), access)
            .FirstOrDefaultAsync(i => i.Id == query.Id, cancellationToken);
        return import?.ToDto() ?? throw new NotFoundException(nameof(LeadImport), query.Id);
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

internal sealed class CreateLeadImportCommandHandler(IUnitOfWork unitOfWork, IReadDbContext db, TimeProvider clock,
    IMetaAdsSyncSignal syncSignal, ICurrentAccess currentAccess)
    : ICommandHandler<CreateLeadImportCommand, LeadImportDto>
{
    public async Task<LeadImportDto> Handle(CreateLeadImportCommand c, CancellationToken cancellationToken)
    {
        // Sincronização do Meta Ads: gerente e corretor pedem a planilha da própria equipe; a conta agregadora (regional,
        // diretor, superadmin) pode pedir a de uma equipe ou, sem managerId, a de todas.
        var access = await currentAccess.GetAsync(cancellationToken);
        // Corretor: só cola texto (os leads ficam com ele) ou pede a sincronização da planilha da equipe.
        if (access.IsBroker && c.Source == "planilha")
            throw new ForbiddenException("Importação por planilha é exclusiva da gerência.");
        // A planilha precisa do arquivo: vem pelo upload (POST /api/leadImports/spreadsheet).
        if (c.Source == "planilha")
            throw new DomainException("Envie o arquivo da planilha pelo upload de \"Importar Leads\".");
        var team = c.Source == "meta-ads" && !access.SeesAllTeams
            ? access.RequireTeam(c.ManagerId)
            : access.ResolveTeam(c.ManagerId);
        var import = LeadImport.Request(c.Source, c.FileName, c.FileSize, c.Content, c.RequestedBy,
            c.RequestedAt ?? clock.GetLocalNow(), team, access.IsBroker ? access.BrokerId : null);
        unitOfWork.Repository<LeadImport>().Add(import);
        // Texto colado: processado na hora. Leads com origem Lead MVP (entra na roleta); se foi um corretor, ficam com ele.
        if (import.Source == "texto")
        {
            var defaults = new ImportedLeadDefaults(Catalogs.PoolStageId, LeadImportProcessing.TextOriginId, "quente", "NC1",
                import.BrokerId);
            var session = await LeadImportSession.StartAsync(unitOfWork, db, clock.GetLocalNow(), cancellationToken);
            foreach (var row in TextLeadRows.Read(c.Content ?? ""))
                session.Add(row, $"Importado de texto (linha {row.RowNumber}).", defaults, team);
            await session.UpdateCountersAsync(cancellationToken);
            import.Complete(session.Summary);
        }
        await unitOfWork.SaveChangesAsync(cancellationToken);
        // "Sincronizar Planilha Agora": acorda o serviço de sincronização em vez de esperar o próximo ciclo.
        if (import.Source == "meta-ads") syncSignal.Request();
        return import.ToDto();
    }
}

internal static class LeadImportProcessing
{
    /// <summary>Texto colado (WhatsApp, listas): Lead MVP, uma das origens da roleta.</summary>
    public const string TextOriginId = "lead-mvp";
    public const long MaxFileSize = 10 * 1024 * 1024;
}

/// <summary>
/// Upload de planilha (.xlsx com todas as abas, ou .csv), processado na hora: os leads válidos e não duplicados entram em
/// Encaminhar como Meta ADS, Quente e NC1. Gerente: leads da equipe dele. Conta agregadora (regional, diretor,
/// superadmin) sem equipe: os leads ficam sem equipe e a Roleta Geral distribui.
/// </summary>
public sealed record UploadLeadSpreadsheetCommand(string FileName, long FileSize, Stream Content, string RequestedBy,
    string? ManagerId = null) : ICommand<LeadImportDto>;

internal sealed class UploadLeadSpreadsheetCommandValidator : AbstractValidator<UploadLeadSpreadsheetCommand>
{
    public UploadLeadSpreadsheetCommandValidator()
    {
        RuleFor(x => x.RequestedBy).NotEmpty().MaximumLength(200);
        RuleFor(x => x.FileName).NotEmpty().MaximumLength(260)
            .Must(n => n.EndsWith(".xlsx", StringComparison.OrdinalIgnoreCase) ||
                       n.EndsWith(".csv", StringComparison.OrdinalIgnoreCase))
            .WithMessage("A planilha deve ser .xlsx ou .csv.");
        RuleFor(x => x.FileSize).GreaterThan(0).WithMessage("O arquivo está vazio.")
            .LessThanOrEqualTo(LeadImportProcessing.MaxFileSize).WithMessage("O arquivo deve ter até 10 MB.");
    }
}

internal sealed class UploadLeadSpreadsheetCommandHandler(IUnitOfWork unitOfWork, IReadDbContext db, TimeProvider clock,
    ICurrentAccess currentAccess, ISpreadsheetFileReader reader)
    : ICommandHandler<UploadLeadSpreadsheetCommand, LeadImportDto>
{
    public async Task<LeadImportDto> Handle(UploadLeadSpreadsheetCommand c, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        if (access.IsBroker) throw new ForbiddenException("Importação por planilha é exclusiva da gerência.");
        var team = access.ResolveTeam(c.ManagerId);

        IReadOnlyList<SpreadsheetTab> tabs;
        try
        {
            tabs = reader.Read(c.FileName, c.Content);
        }
        catch (SpreadsheetFormatException ex)
        {
            throw new DomainException(ex.Message);
        }

        var now = clock.GetLocalNow();
        var import = LeadImport.Request("planilha", c.FileName, c.FileSize, null, c.RequestedBy, now, team);
        unitOfWork.Repository<LeadImport>().Add(import);

        var session = await LeadImportSession.StartAsync(unitOfWork, db, now, cancellationToken);
        var skipped = new List<string>();
        foreach (var tab in SpreadsheetLeadRows.Read(tabs))
        {
            if (tab.SkippedReason is not null)
            {
                skipped.Add($"{tab.Tab} ({tab.SkippedReason})");
                continue;
            }
            foreach (var row in tab.Rows)
                session.Add(row, $"Importado da planilha {c.FileName} (aba {tab.Tab}, linha {row.RowNumber}).",
                    ImportedLeadDefaults.MetaAds, team);
        }
        await session.UpdateCountersAsync(cancellationToken);
        import.Complete(session.Summary);
        if (skipped.Count > 0) import.Annotate($"Abas ignoradas: {string.Join(", ", skipped)}.");
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return import.ToDto();
    }
}
