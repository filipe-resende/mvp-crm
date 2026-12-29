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
    /// <summary>Última verificação das planilhas compartilhadas (Drive) e o problema dela; null = sem problema.</summary>
    public DateTimeOffset? DriveCheckedAt { get; private set; }
    public string? DriveCheckMessage { get; private set; }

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

    public void RecordDriveCheck(DateTimeOffset at, string? message)
    {
        DriveCheckedAt = at;
        DriveCheckMessage = string.IsNullOrWhiteSpace(message) ? null : message;
    }
}

/// <summary>
/// Planilha Google de uma equipe (Id = id da conta do gerente), lida pela service account única do sistema: o gerente
/// só compartilha a planilha com o e-mail dela.
/// </summary>
public sealed class TeamSheet : Entity
{
    public const string DefaultMainTab = "SBPE";

    /// <summary>
    /// Planilha colada pelo link (o trecho entre <c>/d/</c> e <c>/edit</c> da URL); null = nenhuma. As planilhas lidas
    /// pela sincronização são as <see cref="LeadSheet"/> da equipe: esta é uma delas.
    /// </summary>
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

    /// <summary>
    /// A sincronização lê todas as abas da planilha (o nome não importa: entra a aba que tiver as colunas de lead),
    /// menos as cadastradas como inativas aqui. Comparação sem caixa e sem espaços nas pontas.
    /// </summary>
    public bool IsIgnoredTab(string tab) => ExtraTabs.Any(t => !t.Active &&
        string.Equals(t.Name.Trim(), tab.Trim(), StringComparison.OrdinalIgnoreCase));

    /// <summary>Grava o resultado da última sincronização da equipe (soma das planilhas dela).</summary>
    public void RecordSync(MetaAdsSyncResult result) => LastSync = result;
}

/// <summary>
/// Planilha Google lida para uma equipe (Id = ID da planilha no Google; uma planilha é de uma equipe só). Uma equipe
/// pode ter várias: a colada pelo link e as recebidas por compartilhamento. Sem equipe (<see cref="ManagerId"/> null) é
/// a planilha do regional: os leads entram sem equipe, só quem vê todas as equipes os vê e encaminha. Os leads
/// importados guardam de qual planilha vieram (<see cref="Lead.SourceSheetId"/>), para o botão "Excluir leads" apagar só
/// os dela.
/// </summary>
public sealed class LeadSheet : Entity
{
    public const string ByLink = "link";
    public const string ByShare = "compartilhamento";

    /// <summary>Equipe dona da planilha; null = do regional (todas as equipes).</summary>
    public string? ManagerId { get; private set; }
    /// <summary>Nome da planilha no Google (gravado a cada leitura; null até a primeira).</summary>
    public string? Title { get; private set; }
    /// <summary>Como entrou: colada pelo link ou recebida por compartilhamento.</summary>
    public string AddedBy { get; private set; } = ByLink;
    public DateTimeOffset AddedAt { get; private set; }
    public MetaAdsSyncResult? LastSync { get; private set; }

    private LeadSheet() { }

    public LeadSheet(string sheetId, string? managerId, string addedBy, DateTimeOffset addedAt, string? title = null)
        : base(Guard.Required(sheetId, "Id").Trim())
    {
        ManagerId = string.IsNullOrWhiteSpace(managerId) ? null : managerId;
        AddedBy = Guard.OneOf(addedBy, [ByLink, ByShare], nameof(AddedBy));
        AddedAt = addedAt;
        RecordTitle(title);
    }

    public void RecordTitle(string? title)
    {
        if (!string.IsNullOrWhiteSpace(title)) Title = title.Trim();
    }

    public void RecordSync(MetaAdsSyncResult result) => LastSync = result;
}

/// <summary>
/// Lead importado de uma planilha e apagado pelo botão "Excluir leads" do Armazenamento. A planilha continua sendo lida a
/// cada ciclo e a linha dele segue lá: este registro impede que ele seja importado de novo.
/// </summary>
public sealed class DeletedSheetLead : Entity
{
    public string SheetId { get; private set; } = string.Empty;
    /// <summary>Id do lead no Meta (coluna <c>id</c> da planilha).</summary>
    public string? ExternalId { get; private set; }
    /// <summary>Telefone só com dígitos (DDD + número).</summary>
    public string? PhoneDigits { get; private set; }
    public string? Email { get; private set; }
    public DateTimeOffset DeletedAt { get; private set; }

    private DeletedSheetLead() { }

    public DeletedSheetLead(string sheetId, string? externalId, string? phoneDigits, string? email, DateTimeOffset deletedAt)
        : base(NewId())
    {
        SheetId = Guard.Required(sheetId, nameof(SheetId));
        ExternalId = externalId;
        PhoneDigits = phoneDigits;
        Email = email;
        DeletedAt = deletedAt;
    }
}
