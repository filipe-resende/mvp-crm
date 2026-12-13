using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Abstractions.Services;
using CrmApp.Application.Common;
using CrmApp.Domain.Entities;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.MetaAds;

public sealed record MetaAdsSyncResultDto(DateTimeOffset At, string Mode, string Provider, int Imported, int Duplicated, int Errors,
    string? Message = null);

public sealed record SheetTabDto(string Name, bool Active);

public sealed record CampaignRegionDto(string Code, string Region);

/// <summary>
/// Configuração do Meta Ads vista por uma equipe: a parte da empresa (app, intervalo, campanhas) mais a planilha da
/// equipe (<c>ManagerId</c>). <c>ServiceAccountEmail</c> é o e-mail da service account do sistema, com quem o gerente
/// compartilha a planilha (null se a chave não estiver instalada no servidor).
/// </summary>
public sealed record MetaAdsSettingsDto(string AppId, string ApiVersion, int SyncIntervalMinutes,
    MetaAdsSyncResultDto? LastSync, string MainTab, IReadOnlyList<SheetTabDto> ExtraTabs,
    IReadOnlyList<CampaignRegionDto> CampaignRegions, bool FacebookPageConnected, string WebhookCallbackUrl,
    string OauthRedirectPath, string VerifyTokenName, bool AppSecretConfigured, string? SheetId,
    string? ServiceAccountEmail, string? ManagerId);

internal static class MetaAdsMapping
{
    public static MetaAdsSettingsDto ToDto(this MetaAdsSettings s, TeamSheet? sheet, string? managerId,
        string? serviceAccountEmail) => new(s.AppId, s.ApiVersion, s.SyncIntervalMinutes,
        sheet?.LastSync is { } l ? new MetaAdsSyncResultDto(l.At, l.Mode, l.Provider, l.Imported, l.Duplicated, l.Errors, l.Message) : null,
        sheet?.MainTab ?? TeamSheet.DefaultMainTab,
        sheet?.ExtraTabs.Select(t => new SheetTabDto(t.Name, t.Active)).ToList() ?? [],
        s.CampaignRegions.Select(r => new CampaignRegionDto(r.Code, r.Region)).ToList(),
        s.FacebookPageConnected, s.WebhookCallbackUrl, s.OauthRedirectPath, s.VerifyTokenName, s.AppSecretConfigured,
        sheet?.SheetId, serviceAccountEmail, managerId);
}

/// <summary>Configuração da equipe do usuário (quem vê todas escolhe com <c>ManagerId</c>; sem ela, só a parte da empresa).</summary>
public sealed record GetMetaAdsSettingsQuery(string? ManagerId = null) : IQuery<MetaAdsSettingsDto>;

/// <summary>
/// PATCH da configuração. Planilha e abas (<c>SheetId</c>, <c>MainTab</c>, <c>ExtraTabs</c>) são da equipe: gerente da
/// equipe ou quem vê todas. Os demais campos são da empresa: só gerente regional, diretor e superadmin.
/// </summary>
public sealed record UpdateMetaAdsSettingsCommand : ICommand<MetaAdsSettingsDto>
{
    public string? ManagerId { get; init; }
    public Optional<string> AppId { get; init; }
    public Optional<string> ApiVersion { get; init; }
    public Optional<int> SyncIntervalMinutes { get; init; }
    public Optional<string> MainTab { get; init; }
    public Optional<IReadOnlyList<SheetTabDto>> ExtraTabs { get; init; }
    public Optional<IReadOnlyList<CampaignRegionDto>> CampaignRegions { get; init; }
    public Optional<bool> FacebookPageConnected { get; init; }
    public Optional<string> WebhookCallbackUrl { get; init; }
    public Optional<string> OauthRedirectPath { get; init; }
    public Optional<string> VerifyTokenName { get; init; }
    public Optional<bool> AppSecretConfigured { get; init; }
    /// <summary>ID da planilha Google da equipe; <c>null</c> ou vazio remove.</summary>
    public Optional<string?> SheetId { get; init; }

    internal bool ChangesSheet => SheetId.HasValue || MainTab.HasValue || ExtraTabs.HasValue;

    internal bool ChangesCompany => AppId.HasValue || ApiVersion.HasValue || SyncIntervalMinutes.HasValue ||
                                    CampaignRegions.HasValue || FacebookPageConnected.HasValue ||
                                    WebhookCallbackUrl.HasValue || OauthRedirectPath.HasValue ||
                                    VerifyTokenName.HasValue || AppSecretConfigured.HasValue;
}

internal sealed class GetMetaAdsSettingsQueryHandler(IReadDbContext db, ICurrentAccess currentAccess, IGoogleSheetsReader sheets)
    : IQueryHandler<GetMetaAdsSettingsQuery, MetaAdsSettingsDto>
{
    public async Task<MetaAdsSettingsDto> Handle(GetMetaAdsSettingsQuery query, CancellationToken cancellationToken)
    {
        // O corretor também lê (planilha da equipe dele e a última sincronização), para pedir a sincronização;
        // alterar a configuração e testar a conexão continuam exclusivos da gerência.
        var access = await currentAccess.GetAsync(cancellationToken);
        var team = access.ResolveTeam(query.ManagerId);
        var settings = await db.Query<MetaAdsSettings>().FirstOrDefaultAsync(s => s.Id == MetaAdsSettings.SingletonId, cancellationToken)
                       ?? throw new NotFoundException(nameof(MetaAdsSettings), MetaAdsSettings.SingletonId);
        var sheet = team is null ? null : await db.Query<TeamSheet>().FirstOrDefaultAsync(t => t.Id == team, cancellationToken);
        return settings.ToDto(sheet, team, sheets.CredentialEmail);
    }
}

internal sealed class UpdateMetaAdsSettingsCommandValidator : AbstractValidator<UpdateMetaAdsSettingsCommand>
{
    public UpdateMetaAdsSettingsCommandValidator()
    {
        this.WhenSent(x => x.SyncIntervalMinutes, r => r.GreaterThan(0));
        this.WhenSent(x => x.MainTab, r => r.NotEmpty());
        this.WhenSent(x => x.ExtraTabs, r => r.NotNull());
        this.WhenSent(x => x.CampaignRegions, r => r.NotNull());
        this.WhenSent(x => x.SheetId, r => r
            .Matches(SheetIdPattern).When(x => !string.IsNullOrWhiteSpace(x.SheetId.Value))
            .WithMessage("ID da planilha inválido: use o trecho entre /d/ e /edit da URL da planilha."));
    }

    /// <summary>IDs de planilha do Google: letras, números, <c>-</c> e <c>_</c>.</summary>
    private const string SheetIdPattern = @"^\s*[A-Za-z0-9_-]{20,100}\s*$";
}

internal sealed class UpdateMetaAdsSettingsCommandHandler(IUnitOfWork unitOfWork, ICurrentAccess currentAccess,
    IGoogleSheetsReader sheets, TimeProvider clock) : ICommandHandler<UpdateMetaAdsSettingsCommand, MetaAdsSettingsDto>
{
    public async Task<MetaAdsSettingsDto> Handle(UpdateMetaAdsSettingsCommand c, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        access.EnsureManagement();
        var s = await unitOfWork.GetRequiredAsync<MetaAdsSettings>(MetaAdsSettings.SingletonId, cancellationToken);

        if (c.ChangesCompany)
        {
            access.EnsureAllTeams();
            var regions = c.CampaignRegions.HasValue
                ? c.CampaignRegions.Value.Select(r => new CampaignRegion(r.Code, r.Region))
                : s.CampaignRegions.ToList();
            s.Update(c.AppId.Or(s.AppId), c.ApiVersion.Or(s.ApiVersion), c.SyncIntervalMinutes.Or(s.SyncIntervalMinutes),
                regions, c.FacebookPageConnected.Or(s.FacebookPageConnected), c.WebhookCallbackUrl.Or(s.WebhookCallbackUrl),
                c.OauthRedirectPath.Or(s.OauthRedirectPath), c.VerifyTokenName.Or(s.VerifyTokenName),
                c.AppSecretConfigured.Or(s.AppSecretConfigured));
        }

        var team = c.ChangesSheet ? access.RequireTeam(c.ManagerId) : access.ResolveTeam(c.ManagerId);
        TeamSheet? sheet = null;
        if (team is not null)
        {
            sheet = (await unitOfWork.Repository<TeamSheet>().ListAsync(t => t.Id == team, cancellationToken)).FirstOrDefault();
            if (c.ChangesSheet)
            {
                if (sheet is null)
                {
                    await Leads.LeadReferences.EnsureTeamAsync(unitOfWork, team, cancellationToken);
                    sheet = new TeamSheet(team);
                    unitOfWork.Repository<TeamSheet>().Add(sheet);
                }
                var tabs = c.ExtraTabs.HasValue ? c.ExtraTabs.Value.Select(t => new SheetTab(t.Name, t.Active)) : sheet.ExtraTabs.ToList();
                var previous = sheet.SheetId;
                sheet.Configure(c.SheetId.Or(sheet.SheetId), c.MainTab.Or(sheet.MainTab), tabs);
                if (sheet.SheetId != previous) await ReplaceLinkedSheetAsync(team, previous, sheet.SheetId, cancellationToken);
            }
        }

        await unitOfWork.SaveChangesAsync(cancellationToken);
        return s.ToDto(sheet, team, sheets.CredentialEmail);
    }

    /// <summary>
    /// O link é uma das planilhas lidas da equipe: trocar o link troca essa planilha (a antiga deixa de ser lida, os
    /// leads dela ficam); as recebidas por compartilhamento continuam.
    /// </summary>
    private async Task ReplaceLinkedSheetAsync(string team, string? previous, string? current, CancellationToken cancellationToken)
    {
        var repository = unitOfWork.Repository<LeadSheet>();
        if (previous is not null && await repository.GetByIdAsync(previous, cancellationToken) is { } old && old.ManagerId == team)
            repository.Remove(old);
        if (current is null) return;

        var existing = await repository.GetByIdAsync(current, cancellationToken);
        if (existing is null) repository.Add(new LeadSheet(current, team, LeadSheet.ByLink, clock.GetUtcNow()));
        else if (existing.ManagerId != team) throw new ConflictException("Esta planilha já é usada por outra equipe.");
    }
}

// ---------- Planilhas das equipes (Armazenamento) ----------

/// <summary>
/// Planilha lida para uma equipe, como aparece acima da tabela do Armazenamento: equipe (nome do gerente; sem equipe =
/// planilha do regional, <c>ManagerId</c> null), ID (link),
/// nome no Google (null até a primeira leitura), como entrou (<c>link</c> ou <c>compartilhamento</c>) e quantos leads
/// vieram dela (os que o X apaga).
/// </summary>
public sealed record TeamSheetSummaryDto(string? ManagerId, string TeamName, string SheetId, string? SheetTitle,
    DateTimeOffset? LastSyncAt, string AddedBy, int LeadCount);

/// <summary>Planilhas que o usuário vê: as da própria equipe (gerente e corretor) ou todas (quem vê todas).</summary>
public sealed record GetTeamSheetsQuery : IQuery<IReadOnlyList<TeamSheetSummaryDto>>;

internal sealed class GetTeamSheetsQueryHandler(IReadDbContext db, ICurrentAccess currentAccess)
    : IQueryHandler<GetTeamSheetsQuery, IReadOnlyList<TeamSheetSummaryDto>>
{
    /// <summary>Nome mostrado no lugar da equipe para as planilhas do regional.</summary>
    public const string RegionalTeamName = "Regional (todas as equipes)";

    public async Task<IReadOnlyList<TeamSheetSummaryDto>> Handle(GetTeamSheetsQuery query, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var sheets = db.Query<LeadSheet>();
        if (!access.SeesAllTeams) sheets = sheets.Where(s => s.ManagerId == access.TeamId);

        var list = await sheets.ToListAsync(cancellationToken);
        var ids = list.Select(s => s.Id).ToList();
        var teamIds = list.Where(s => s.ManagerId != null).Select(s => s.ManagerId!).Distinct().ToList();
        var names = await db.Query<Account>().Where(a => teamIds.Contains(a.Id))
            .ToDictionaryAsync(a => a.Id, a => a.Name, cancellationToken);
        var counts = await db.Query<Lead>()
            .Where(l => l.SourceSheetId != null && ids.Contains(l.SourceSheetId))
            .GroupBy(l => new { l.SourceSheetId, l.ManagerId })
            .Select(g => new { g.Key.SourceSheetId, g.Key.ManagerId, Count = g.Count() })
            .ToListAsync(cancellationToken);
        return list
            .Select(s => new TeamSheetSummaryDto(s.ManagerId,
                s.ManagerId is null ? RegionalTeamName : names.GetValueOrDefault(s.ManagerId, s.ManagerId), s.Id, s.Title,
                s.LastSync?.At, s.AddedBy,
                counts.Where(c => c.SourceSheetId == s.Id && c.ManagerId == s.ManagerId).Sum(c => c.Count)))
            .OrderBy(s => s.TeamName, StringComparer.CurrentCultureIgnoreCase)
            .ThenBy(s => s.SheetTitle ?? s.SheetId, StringComparer.CurrentCultureIgnoreCase)
            .ToList();
    }
}

/// <summary>
/// O X da planilha no Armazenamento: a planilha deixa de ser lida e os leads importados dela (na equipe dela) são
/// apagados, estejam na etapa que estiverem (agendamentos e histórico vão junto, como na exclusão de um lead). Se ela
/// estava compartilhada com a service account, não volta sozinha. Gerente: só as da equipe dele; corretor: 403.
/// Devolve quantos leads foram apagados.
/// </summary>
public sealed record RemoveLeadSheetCommand(string SheetId) : ICommand<int>;

internal sealed class RemoveLeadSheetCommandHandler(IUnitOfWork unitOfWork, ICurrentAccess currentAccess, TimeProvider clock)
    : ICommandHandler<RemoveLeadSheetCommand, int>
{
    public async Task<int> Handle(RemoveLeadSheetCommand command, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        access.EnsureManagement();
        var sheet = await unitOfWork.Repository<LeadSheet>().GetByIdAsync(command.SheetId, cancellationToken);
        if (sheet is null || !(access.SeesAllTeams || sheet.ManagerId == access.TeamId))
            throw new NotFoundException("Planilha", command.SheetId);

        var leads = await unitOfWork.Repository<Lead>()
            .ListAsync(l => l.SourceSheetId == sheet.Id && l.ManagerId == sheet.ManagerId, cancellationToken);
        foreach (var lead in leads) unitOfWork.Repository<Lead>().Remove(lead);
        // Como na exclusão de um lead: sai da contagem da etapa; a origem continua contando os recebidos.
        foreach (var group in leads.GroupBy(l => l.StageId))
            (await unitOfWork.GetRequiredAsync<Stage>(group.Key, cancellationToken)).Add(-group.Count());

        unitOfWork.Repository<LeadSheet>().Remove(sheet);
        if (sheet.ManagerId is not null &&
            await unitOfWork.Repository<TeamSheet>().GetByIdAsync(sheet.ManagerId, cancellationToken) is { } team &&
            team.SheetId == sheet.Id)
            team.ClearSheet();
        if (await unitOfWork.Repository<ReceivedSheet>().GetByIdAsync(sheet.Id, cancellationToken) is { } received)
            received.MarkRemoved(clock.GetUtcNow());

        await unitOfWork.SaveChangesAsync(cancellationToken);
        return leads.Count;
    }
}
