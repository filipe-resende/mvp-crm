namespace CrmApp.Workers;

/// <summary>
/// Configuração da automação de leads (seção "LeadAutomation"). O intervalo de leitura da planilha não fica aqui: é o
/// <c>syncIntervalMinutes</c> da configuração do Meta Ads, editável pela gerência.
/// </summary>
public sealed class LeadAutomationOptions
{
    public const string SectionName = "LeadAutomation";

    /// <summary>Liga o serviço. Desligue em instâncias extras da API para só uma sincronizar.</summary>
    public bool Enabled { get; set; } = true;

    /// <summary>Espera antes do primeiro ciclo, para a API terminar de subir.</summary>
    public int StartupDelaySeconds { get; set; } = 15;

    /// <summary>Prazo, em dias corridos, para o corretor agendar com o lead; sem agendamento, o lead volta para a fila.</summary>
    public int ReturnAfterDays { get; set; } = 6;
}
