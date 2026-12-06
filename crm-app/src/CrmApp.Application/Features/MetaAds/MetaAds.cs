using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Entities;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.MetaAds;

public sealed record MetaAdsSyncResultDto(DateTimeOffset At, string Mode, string Provider, int Imported, int Duplicated, int Errors);

public sealed record SheetTabDto(string Name, bool Active);

public sealed record CampaignRegionDto(string Code, string Region);

public sealed record MetaAdsSettingsDto(string AppId, string ApiVersion, int SyncIntervalMinutes,
    MetaAdsSyncResultDto? LastSync, string MainTab, IReadOnlyList<SheetTabDto> ExtraTabs,
    IReadOnlyList<CampaignRegionDto> CampaignRegions, bool FacebookPageConnected, string WebhookCallbackUrl,
    string OauthRedirectPath, string VerifyTokenName, bool AppSecretConfigured);

internal static class MetaAdsMapping
{
    public static MetaAdsSettingsDto ToDto(this MetaAdsSettings s) => new(s.AppId, s.ApiVersion, s.SyncIntervalMinutes,
        s.LastSync is { } l ? new MetaAdsSyncResultDto(l.At, l.Mode, l.Provider, l.Imported, l.Duplicated, l.Errors) : null,
        s.MainTab, s.ExtraTabs.Select(t => new SheetTabDto(t.Name, t.Active)).ToList(),
        s.CampaignRegions.Select(r => new CampaignRegionDto(r.Code, r.Region)).ToList(),
        s.FacebookPageConnected, s.WebhookCallbackUrl, s.OauthRedirectPath, s.VerifyTokenName, s.AppSecretConfigured);
}

public sealed record GetMetaAdsSettingsQuery : IQuery<MetaAdsSettingsDto>;

/// <summary>PATCH do objeto único de configuração do Meta Ads.</summary>
public sealed record UpdateMetaAdsSettingsCommand : ICommand<MetaAdsSettingsDto>
{
    public Optional<string> AppId { get; init; }
    public Optional<string> ApiVersion { get; init; }
    public Optional<int> SyncIntervalMinutes { get; init; }
    public Optional<MetaAdsSyncResultDto?> LastSync { get; init; }
    public Optional<string> MainTab { get; init; }
    public Optional<IReadOnlyList<SheetTabDto>> ExtraTabs { get; init; }
    public Optional<IReadOnlyList<CampaignRegionDto>> CampaignRegions { get; init; }
    public Optional<bool> FacebookPageConnected { get; init; }
    public Optional<string> WebhookCallbackUrl { get; init; }
    public Optional<string> OauthRedirectPath { get; init; }
    public Optional<string> VerifyTokenName { get; init; }
    public Optional<bool> AppSecretConfigured { get; init; }
}

internal sealed class GetMetaAdsSettingsQueryHandler(IReadDbContext db) : IQueryHandler<GetMetaAdsSettingsQuery, MetaAdsSettingsDto>
{
    public async Task<MetaAdsSettingsDto> Handle(GetMetaAdsSettingsQuery query, CancellationToken cancellationToken) =>
        (await db.Query<MetaAdsSettings>().FirstOrDefaultAsync(s => s.Id == MetaAdsSettings.SingletonId, cancellationToken)
         ?? throw new NotFoundException(nameof(MetaAdsSettings), MetaAdsSettings.SingletonId)).ToDto();
}

internal sealed class UpdateMetaAdsSettingsCommandValidator : AbstractValidator<UpdateMetaAdsSettingsCommand>
{
    public UpdateMetaAdsSettingsCommandValidator()
    {
        this.WhenSent(x => x.SyncIntervalMinutes, r => r.GreaterThan(0));
        this.WhenSent(x => x.MainTab, r => r.NotEmpty());
        this.WhenSent(x => x.ExtraTabs, r => r.NotNull());
        this.WhenSent(x => x.CampaignRegions, r => r.NotNull());
    }
}

internal sealed class UpdateMetaAdsSettingsCommandHandler(IUnitOfWork unitOfWork)
    : ICommandHandler<UpdateMetaAdsSettingsCommand, MetaAdsSettingsDto>
{
    public async Task<MetaAdsSettingsDto> Handle(UpdateMetaAdsSettingsCommand c, CancellationToken cancellationToken)
    {
        var s = await unitOfWork.GetRequiredAsync<MetaAdsSettings>(MetaAdsSettings.SingletonId, cancellationToken);
        var lastSync = c.LastSync.HasValue
            ? c.LastSync.Value is { } l ? new MetaAdsSyncResult(l.At, l.Mode, l.Provider, l.Imported, l.Duplicated, l.Errors) : null
            : s.LastSync;
        var extraTabs = c.ExtraTabs.HasValue ? c.ExtraTabs.Value.Select(t => new SheetTab(t.Name, t.Active)) : s.ExtraTabs.ToList();
        var regions = c.CampaignRegions.HasValue
            ? c.CampaignRegions.Value.Select(r => new CampaignRegion(r.Code, r.Region))
            : s.CampaignRegions.ToList();

        s.Update(c.AppId.Or(s.AppId), c.ApiVersion.Or(s.ApiVersion), c.SyncIntervalMinutes.Or(s.SyncIntervalMinutes),
            lastSync, c.MainTab.Or(s.MainTab), extraTabs, regions, c.FacebookPageConnected.Or(s.FacebookPageConnected),
            c.WebhookCallbackUrl.Or(s.WebhookCallbackUrl), c.OauthRedirectPath.Or(s.OauthRedirectPath),
            c.VerifyTokenName.Or(s.VerifyTokenName), c.AppSecretConfigured.Or(s.AppSecretConfigured));
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return s.ToDto();
    }
}
