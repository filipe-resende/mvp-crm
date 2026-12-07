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
    public static readonly IReadOnlyCollection<string> AccountRoles = ["corretor", "gerente", "diretor", "superadmin"];
    public static readonly IReadOnlyCollection<string> AccountStatuses = ["pendente", "ativo", "suspenso", "reprovado"];
    public static readonly IReadOnlyCollection<string> LeadImportSources = ["planilha", "texto", "meta-ads"];
    public static readonly IReadOnlyCollection<string> LeadImportStatuses = ["pendente", "processando", "concluido", "erro"];
    public static readonly IReadOnlyCollection<string> IncomeTones = ["neutral", "primary", "warning", "accent"];
    public static readonly IReadOnlyCollection<string> AppointmentKinds = ["visita", "proposta", "stand", "retorno"];
    public static readonly IReadOnlyCollection<string> AppointmentStatuses = ["agendada", "confirmada", "realizada", "nao-compareceu", "cancelada"];

    public static readonly IReadOnlyCollection<string> GoalScopes = ["equipe", "individual"];

    public static readonly IReadOnlyCollection<string> LaunchStatuses = ["breve-lancamento", "em-construcao", "fase-final", "pronto-morar"];
    public static readonly IReadOnlyCollection<string> LaunchUnitStatuses = ["disponivel", "reservada", "vendida"];

    /// <summary>Tabela de pagamento: Banco Caixa, Direta Construtora ou Especial sem correção.</summary>
    public static readonly IReadOnlyCollection<string> ProposalTables = ["caixa", "direta", "especial"];
    public static readonly IReadOnlyCollection<string> ProposalStatuses = ["rascunho", "enviada", "aceita", "recusada"];

    /// <summary>Alertas sonoros aceitos, em minutos antes do início (0 = na hora exata).</summary>
    public static readonly IReadOnlyCollection<int> AppointmentAlertMinutes = [60, 30, 5, 0];
}
