using CrmApp.Domain.Common;

namespace CrmApp.Domain.Entities;

public sealed record MetaAdsSyncResult(DateTimeOffset At, string Mode, string Provider, int Imported, int Duplicated, int Errors);

public sealed record SheetTab(string Name, bool Active);

public sealed record CampaignRegion(string Code, string Region);

/// <summary>Configuração única (singleton) da integração com o Meta Ads.</summary>
public sealed class MetaAdsSettings : Entity
{
    public const string SingletonId = "default";

    public string AppId { get; private set; } = string.Empty;
    public string ApiVersion { get; private set; } = string.Empty;
    public int SyncIntervalMinutes { get; private set; }
    public MetaAdsSyncResult? LastSync { get; private set; }
    public string MainTab { get; private set; } = string.Empty;
    public List<SheetTab> ExtraTabs { get; private set; } = [];
    public List<CampaignRegion> CampaignRegions { get; private set; } = [];
    public bool FacebookPageConnected { get; private set; }
    public string WebhookCallbackUrl { get; private set; } = string.Empty;
    public string OauthRedirectPath { get; private set; } = string.Empty;
    public string VerifyTokenName { get; private set; } = string.Empty;
    public bool AppSecretConfigured { get; private set; }

    private MetaAdsSettings() { }

    public MetaAdsSettings(string appId, string apiVersion, int syncIntervalMinutes, MetaAdsSyncResult? lastSync,
        string mainTab, IEnumerable<SheetTab> extraTabs, IEnumerable<CampaignRegion> campaignRegions,
        bool facebookPageConnected, string webhookCallbackUrl, string oauthRedirectPath, string verifyTokenName,
        bool appSecretConfigured) : base(SingletonId)
    {
        Update(appId, apiVersion, syncIntervalMinutes, lastSync, mainTab, extraTabs, campaignRegions,
            facebookPageConnected, webhookCallbackUrl, oauthRedirectPath, verifyTokenName, appSecretConfigured);
    }

    public void Update(string appId, string apiVersion, int syncIntervalMinutes, MetaAdsSyncResult? lastSync,
        string mainTab, IEnumerable<SheetTab> extraTabs, IEnumerable<CampaignRegion> campaignRegions,
        bool facebookPageConnected, string webhookCallbackUrl, string oauthRedirectPath, string verifyTokenName,
        bool appSecretConfigured)
    {
        if (syncIntervalMinutes <= 0) throw new DomainException("O intervalo de sincronização deve ser maior que zero.");
        AppId = appId.Trim();
        ApiVersion = apiVersion.Trim();
        SyncIntervalMinutes = syncIntervalMinutes;
        LastSync = lastSync;
        MainTab = mainTab.Trim();
        ExtraTabs = extraTabs.ToList();
        CampaignRegions = campaignRegions.ToList();
        FacebookPageConnected = facebookPageConnected;
        WebhookCallbackUrl = webhookCallbackUrl;
        OauthRedirectPath = oauthRedirectPath;
        VerifyTokenName = verifyTokenName;
        AppSecretConfigured = appSecretConfigured;
    }
}
