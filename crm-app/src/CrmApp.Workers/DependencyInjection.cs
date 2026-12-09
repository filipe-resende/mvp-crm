using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace CrmApp.Workers;

public static class DependencyInjection
{
    /// <summary>Registra os serviços em segundo plano (automação de leads) e a sua configuração.</summary>
    public static IServiceCollection AddWorkers(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<LeadAutomationOptions>()
            .Bind(configuration.GetSection(LeadAutomationOptions.SectionName))
            .Validate(o => o.ReturnAfterHours > 0, "LeadAutomation:ReturnAfterHours deve ser maior que zero.")
            .ValidateOnStart();
        services.AddHostedService<LeadAutomationWorker>();
        return services;
    }
}
