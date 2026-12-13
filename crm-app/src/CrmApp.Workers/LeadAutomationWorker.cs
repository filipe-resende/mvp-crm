using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Services;
using CrmApp.Application.Features.LeadDistribution;
using CrmApp.Application.Features.MetaAds;
using CrmApp.Domain.Entities;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace CrmApp.Workers;

/// <summary>
/// Ciclo de automação dos leads, repetido a cada <c>syncIntervalMinutes</c> da configuração do Meta Ads (padrão 1 min)
/// ou na hora em que alguém pede "Sincronizar Planilha Agora":
/// <list type="number">
/// <item>procura no Google Drive as planilhas compartilhadas com a service account e liga à equipe do gerente que
/// compartilhou;</item>
/// <item>importa as linhas novas da planilha do Meta Ads;</item>
/// <item>devolve à fila os leads sem agendamento do corretor no prazo (6 dias);</item>
/// <item>encerra as ofertas da roleta sem atendimento em 1 min (vencidas são checadas a cada ciclo);</item>
/// <item>oferece pela Roleta do Dia os leads da fila, de qualquer data (o lead só fica com o corretor quando ele inicia o
/// atendimento).</item>
/// </list>
/// Cada etapa roda num escopo próprio: a falha de uma não desfaz nem bloqueia as outras. Ao fim de cada ciclo o log
/// mostra a hora da execução e a da próxima (horário de Brasília).
/// </summary>
internal sealed class LeadAutomationWorker(
    IServiceScopeFactory scopes,
    IMetaAdsSyncSignal signal,
    IOptions<LeadAutomationOptions> options,
    TimeProvider clock,
    ILogger<LeadAutomationWorker> logger) : BackgroundService
{
    private static readonly TimeSpan FallbackInterval = TimeSpan.FromMinutes(1);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var settings = options.Value;
        if (!settings.Enabled)
        {
            logger.LogInformation("Automação de leads desligada (LeadAutomation:Enabled = false).");
            return;
        }

        logger.LogInformation(
            "Automação de leads iniciada: planilha do Meta Ads, devolução após {Days} dias sem agendamento e Roleta do Dia.",
            settings.ReturnAfterDays);
        // Deixa a API terminar de subir (migrations e seed) antes do primeiro ciclo.
        await Task.Delay(TimeSpan.FromSeconds(Math.Max(0, settings.StartupDelaySeconds)), stoppingToken);

        while (!stoppingToken.IsCancellationRequested)
        {
            var startedAt = Now();
            var interval = await RunCycleAsync(settings, stoppingToken);
            logger.LogInformation(
                "Automação de leads: ciclo executado em {StartedAt:dd/MM/yyyy HH:mm:ss}; próxima execução em {NextAt:dd/MM/yyyy HH:mm:ss} (a cada {Minutes} min ou antes, se alguém pedir \"Sincronizar Planilha Agora\").",
                startedAt, Now() + interval, interval.TotalMinutes);
            try
            {
                await signal.WaitAsync(interval, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
        }
    }

    /// <summary>Hora atual no horário de Brasília.</summary>
    private DateTimeOffset Now() => clock.GetUtcNow().ToOffset(Appointment.BusinessOffset);

    private async Task<TimeSpan> RunCycleAsync(LeadAutomationOptions settings, CancellationToken stoppingToken)
    {
        var interval = FallbackInterval;

        var discovered = await RunStepAsync("verificação das planilhas compartilhadas",
            sender => sender.Send(new DiscoverSharedSheetsCommand(), stoppingToken), stoppingToken);
        if (discovered is not null)
        {
            if (discovered.Linked > 0)
                logger.LogInformation("Drive: {Linked} planilha(s) ligada(s) sozinha(s) à equipe do gerente que compartilhou.",
                    discovered.Linked);
            if (discovered.Pending > 0)
                logger.LogInformation("Drive: {Pending} planilha(s) recebida(s) esperando a escolha da equipe.", discovered.Pending);
            if (discovered.Message is not null)
                logger.LogWarning("Drive: {Message}", discovered.Message);
        }

        var sync = await RunStepAsync("sincronização da planilha do Meta Ads",
            sender => sender.Send(new SyncMetaAdsSheetCommand(), stoppingToken), stoppingToken);
        if (sync is not null)
        {
            interval = TimeSpan.FromMinutes(Math.Max(1, sync.IntervalMinutes));
            if (sync.Created > 0)
                logger.LogInformation("Meta Ads: {Created} lead(s) importado(s), {Duplicated} duplicado(s), {Invalid} inválido(s).",
                    sync.Created, sync.Duplicated, sync.Invalid);
            if (sync.Ran && sync.Message is not null)
                logger.LogWarning("Meta Ads: {Message}", sync.Message);
        }

        var returned = await RunStepAsync("devolução de leads sem agendamento",
            sender => sender.Send(new ReturnStaleLeadsCommand(TimeSpan.FromDays(settings.ReturnAfterDays)), stoppingToken),
            stoppingToken);
        if (returned > 0)
            logger.LogInformation("{Count} lead(s) voltaram para a fila após {Days} dias sem agendamento do corretor.",
                returned, settings.ReturnAfterDays);

        var expired = await RunStepAsync("ofertas da roleta vencidas",
            sender => sender.Send(new ExpireLeadOffersCommand(), stoppingToken), stoppingToken);
        if (expired > 0)
            logger.LogInformation("{Count} oferta(s) da roleta venceram sem atendimento e passam para o próximo corretor.", expired);

        var distributed = await RunStepAsync("distribuição pela Roleta do Dia",
            sender => sender.Send(new DistributePoolLeadsCommand(), stoppingToken), stoppingToken);
        if (distributed > 0)
            logger.LogInformation("Roleta do Dia: {Count} lead(s) distribuído(s).", distributed);

        return interval;
    }

    private async Task<T?> RunStepAsync<T>(string step, Func<ISender, Task<T>> run, CancellationToken stoppingToken)
    {
        try
        {
            await using var scope = scopes.CreateAsyncScope();
            return await run(scope.ServiceProvider.GetRequiredService<ISender>());
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            // Erro inesperado (banco fora do ar, conflito de concorrência...): registra e tenta no próximo ciclo.
            logger.LogError(ex, "Falha na etapa de {Step}; nova tentativa no próximo ciclo.", step);
            return default;
        }
    }
}
