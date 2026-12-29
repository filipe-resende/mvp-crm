namespace CrmApp.Domain.Common;

/// <summary>
/// Valores aceitos pelos campos categóricos. São mantidos como texto (e não enum)
/// para preservar exatamente o contrato JSON usado pelo crm-web ("a-vista", "NC0"...).
/// </summary>
public static class Catalogs
{
    public static readonly IReadOnlyCollection<string> Temperatures = ["quente", "morno", "frio"];
    public static readonly IReadOnlyCollection<string> Awareness = ["NC0", "NC1", "NC2", "NC3"];
    public static readonly IReadOnlyCollection<string> LeadPurposes = ["moradia", "investimento"];
    public static readonly IReadOnlyCollection<string> LeadTimeframes = ["imediato", "curto", "medio", "longo"];
    public static readonly IReadOnlyCollection<string> PaymentMethods = ["tabela-direta", "financiamento", "investidor", "a-vista"];
    public static readonly IReadOnlyCollection<string> QueueItemKinds = ["tarefa", "lead", "visita"];
    public static readonly IReadOnlyCollection<string> AccountRoles = ["corretor", "gerente", "gerente-regional", "diretor", "superadmin"];

    public const string BrokerRole = "corretor";
    public const string ManagerRole = "gerente";
    public const string RegionalManagerRole = "gerente-regional";

    /// <summary>Cargos que veem os leads de todas as equipes (acompanham os gerentes).</summary>
    public static readonly IReadOnlyCollection<string> AllTeamsRoles = ["gerente-regional", "diretor", "superadmin"];
    /// <summary>Cargos que veem o histórico de passagem do lead pelos corretores.</summary>
    public static readonly IReadOnlyCollection<string> BrokerHistoryRoles = ["gerente", "gerente-regional"];
    public static readonly IReadOnlyCollection<string> AccountStatuses = ["pendente", "ativo", "suspenso", "reprovado"];
    public static readonly IReadOnlyCollection<string> LeadImportSources = ["planilha", "texto", "meta-ads"];
    public static readonly IReadOnlyCollection<string> LeadImportStatuses = ["pendente", "processando", "concluido", "erro"];

    /// <summary>Etapa da fila de distribuição (pool): leads sem corretor aguardando encaminhamento.</summary>
    public const string PoolStageId = "encaminhar";

    /// <summary>Origens cujos leads novos entram na Roleta do Dia (mesma lista do crm-web, <c>ROULETTE_ORIGIN_IDS</c>).</summary>
    public static readonly IReadOnlyCollection<string> RouletteOriginIds = ["meta-ads", "lead-mvp", "site-forja"];

    /// <summary>Origem dos leads importados da planilha do Meta Ads.</summary>
    public const string MetaAdsOriginId = "meta-ads";

    public static readonly IReadOnlyCollection<string> IncomeTones = ["neutral", "primary", "warning", "accent"];
    public static readonly IReadOnlyCollection<string> AppointmentKinds = ["visita", "proposta", "stand", "retorno"];
    /// <summary>Tipos de turno de escala: ação externa, Blip, reunião mensal, espontâneo e outros.</summary>
    public static readonly IReadOnlyCollection<string> ScheduleShiftKinds = ["acao-externa", "blip", "reuniao-mensal", "espontaneo", "outros"];
    public static readonly IReadOnlyCollection<string> AppointmentStatuses = ["agendada", "confirmada", "realizada", "nao-compareceu", "cancelada"];

    public static readonly IReadOnlyCollection<string> GoalScopes = ["equipe", "individual"];

    public static readonly IReadOnlyCollection<string> LaunchStatuses = ["breve-lancamento", "em-construcao", "fase-final", "pronto-morar"];
    public static readonly IReadOnlyCollection<string> LaunchUnitStatuses = ["disponivel", "reservada", "vendida"];

    /// <summary>Tabela de pagamento: Banco Caixa, Direta Construtora ou Especial sem correção.</summary>
    public static readonly IReadOnlyCollection<string> ProposalTables = ["caixa", "direta", "especial"];
    public static readonly IReadOnlyCollection<string> ProposalStatuses = ["rascunho", "enviada", "aceita", "recusada"];

    /// <summary>Programa de financiamento Caixa (uso interno do montador).</summary>
    public static readonly IReadOnlyCollection<string> FinancingPrograms = ["mcmv", "sbpe"];
    /// <summary>Sistema de amortização: 80% Price (parcelas fixas) ou 90% SAC (decrescentes).</summary>
    public static readonly IReadOnlyCollection<string> AmortizationSystems = ["price", "sac"];
    /// <summary>Início do parcelamento da entrada: 30 dias após o último sinal, mês seguinte ao contrato ou data escolhida.</summary>
    public static readonly IReadOnlyCollection<string> InstallmentStarts = ["auto", "contrato", "personalizada"];

    /// <summary>Alertas sonoros aceitos, em minutos antes do início (0 = na hora exata).</summary>
    public static readonly IReadOnlyCollection<int> AppointmentAlertMinutes = [60, 30, 5, 0];
}
