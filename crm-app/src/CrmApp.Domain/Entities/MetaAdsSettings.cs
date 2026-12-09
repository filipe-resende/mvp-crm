using CrmApp.Domain.Common;

namespace CrmApp.Domain.Entities;

/// <summary>Resultado de uma sincronização; <c>Message</c> descreve a falha ou o aviso (aba ausente, planilha sem acesso...).</summary>
public sealed record MetaAdsSyncResult(DateTimeOffset At, string Mode, string Provider, int Imported, int Duplicated, int Errors,
    string? Message = null);

public sealed record SheetTab(string Name, bool Active);

public sealed record CampaignRegion(string Code, string Region);

/// <summary>
/// Configuração da empresa (singleton) para o Meta Ads: app do Facebook, intervalo de leitura e tabela de conversão de
/// campanhas. A planilha de cada equipe fica em <see cref="TeamSheet"/>.
/// </summary>
public sealed class MetaAdsSettings : Entity
{
    public const string SingletonId = "default";

    public string AppId { get; private set; } = string.Empty;
    public string ApiVersion { get; private set; } = string.Empty;
    public int SyncIntervalMinutes { get; private set; }
    public List<CampaignRegion> CampaignRegions { get; private set; } = [];
    public bool FacebookPageConnected { get; private set; }
    public string WebhookCallbackUrl { get; private set; } = string.Empty;
    public string OauthRedirectPath { get; private set; } = string.Empty;
    public string VerifyTokenName { get; private set; } = string.Empty;
    public bool AppSecretConfigured { get; private set; }

    private MetaAdsSettings() { }

    public MetaAdsSettings(string appId, string apiVersion, int syncIntervalMinutes,
        IEnumerable<CampaignRegion> campaignRegions, bool facebookPageConnected, string webhookCallbackUrl,
        string oauthRedirectPath, string verifyTokenName, bool appSecretConfigured) : base(SingletonId)
    {
        Update(appId, apiVersion, syncIntervalMinutes, campaignRegions, facebookPageConnected, webhookCallbackUrl,
            oauthRedirectPath, verifyTokenName, appSecretConfigured);
    }

    public void Update(string appId, string apiVersion, int syncIntervalMinutes,
        IEnumerable<CampaignRegion> campaignRegions, bool facebookPageConnected, string webhookCallbackUrl,
        string oauthRedirectPath, string verifyTokenName, bool appSecretConfigured)
    {
        if (syncIntervalMinutes <= 0) throw new DomainException("O intervalo de sincronização deve ser maior que zero.");
        AppId = appId.Trim();
        ApiVersion = apiVersion.Trim();
        SyncIntervalMinutes = syncIntervalMinutes;
        CampaignRegions = campaignRegions.ToList();
        FacebookPageConnected = facebookPageConnected;
        WebhookCallbackUrl = webhookCallbackUrl;
        OauthRedirectPath = oauthRedirectPath;
        VerifyTokenName = verifyTokenName;
        AppSecretConfigured = appSecretConfigured;
    }
}

/// <summary>
/// Planilha Google de uma equipe (Id = id da conta do gerente), lida pela service account única do sistema: o gerente
/// só compartilha a planilha com o e-mail dela.
/// </summary>
public sealed class TeamSheet : Entity
{
    public const string DefaultMainTab = "SBPE";

    /// <summary>ID da planilha (o trecho entre <c>/d/</c> e <c>/edit</c> da URL); null = não configurada.</summary>
    public string? SheetId { get; private set; }
    public string MainTab { get; private set; } = DefaultMainTab;
    public List<SheetTab> ExtraTabs { get; private set; } = [];
    public MetaAdsSyncResult? LastSync { get; private set; }

    private TeamSheet() { }

    public TeamSheet(string managerId, string? sheetId = null, string mainTab = DefaultMainTab,
        IEnumerable<SheetTab>? extraTabs = null, MetaAdsSyncResult? lastSync = null) : base(managerId)
    {
        Configure(sheetId, mainTab, extraTabs ?? []);
        LastSync = lastSync;
    }

    public void Configure(string? sheetId, string mainTab, IEnumerable<SheetTab> extraTabs)
    {
        SheetId = string.IsNullOrWhiteSpace(sheetId) ? null : sheetId.Trim();
        MainTab = Guard.Required(mainTab, nameof(MainTab)).Trim();
        ExtraTabs = extraTabs.ToList();
    }

    /// <summary>Abas lidas: a principal e as extras ativas, sem repetição.</summary>
    public IReadOnlyList<string> ActiveTabs => new[] { MainTab }
        .Concat(ExtraTabs.Where(t => t.Active).Select(t => t.Name))
        .Where(name => !string.IsNullOrWhiteSpace(name))
        .Distinct(StringComparer.Ordinal)
        .ToList();

    /// <summary>Grava o resultado da última sincronização (automática ou manual).</summary>
    public void RecordSync(MetaAdsSyncResult result) => LastSync = result;
}
