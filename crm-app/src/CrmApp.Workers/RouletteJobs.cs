using System.Collections.Concurrent;
using System.Threading.Channels;
using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Services;
using CrmApp.Application.Features.LeadDistribution;
using CrmApp.Domain.Entities;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace CrmApp.Workers;

/// <summary>
/// Fila em memória das tarefas da roleta ("Distribuir leads" / "Redistribuir leads"). Guarda as últimas tarefas para a
/// tela acompanhar; ao reiniciar a API a fila e o histórico somem (a roleta automática segue distribuindo).
/// </summary>
internal sealed class RouletteJobQueue(TimeProvider clock) : IRouletteJobQueue
{
    private const int KeepLast = 200;
    private readonly Channel<RouletteJob> _channel = Channel.CreateUnbounded<RouletteJob>(new() { SingleReader = true });
    private readonly ConcurrentDictionary<string, RouletteJob> _jobs = new();

    public RouletteJob Enqueue(string dayId, string kind, string? managerId)
    {
        // Pedido repetido para a mesma roleta enquanto o anterior não terminou: devolve o que já está na fila.
        var running = _jobs.Values.FirstOrDefault(j => j.DayId == dayId && j.Status is "pendente" or "processando");
        if (running is not null) return running;

        var job = new RouletteJob(Guid.NewGuid().ToString("N")[..12], dayId, kind, managerId, clock.GetLocalNow());
        _jobs[job.Id] = job;
        foreach (var old in _jobs.Values.OrderByDescending(j => j.RequestedAt).Skip(KeepLast)) _jobs.TryRemove(old.Id, out _);
        _channel.Writer.TryWrite(job);
        return job;
    }

    public RouletteJob? Get(string id) => _jobs.GetValueOrDefault(id);

    public ValueTask<RouletteJob> DequeueAsync(CancellationToken cancellationToken) =>
        _channel.Reader.ReadAsync(cancellationToken);
}

/// <summary>Processa as tarefas da roleta uma por vez, cada uma no seu escopo, fora da requisição da tela.</summary>
internal sealed class RouletteJobWorker(IRouletteJobQueue queue, IServiceScopeFactory scopes, TimeProvider clock,
    ILogger<RouletteJobWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            RouletteJob job;
            try
            {
                job = await queue.DequeueAsync(stoppingToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }

            job.Status = "processando";
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var sender = scope.ServiceProvider.GetRequiredService<ISender>();
                job.Result = await sender.Send(new RunRouletteJobCommand(job.DayId, job.Kind), stoppingToken);
                job.Status = "concluido";
                logger.LogInformation(
                    "Roleta ({Kind}) executada em {At:dd/MM/yyyy HH:mm:ss}: {Distributed} lead(s) distribuído(s), {Waiting} na fila.",
                    job.Kind, clock.GetUtcNow().ToOffset(Appointment.BusinessOffset), job.Result.Distributed, job.Result.Waiting);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                job.Status = "erro";
                job.Message = ex is Domain.Common.DomainException ? ex.Message : "A distribuição falhou. Tente de novo.";
                logger.LogError(ex, "Falha na tarefa da roleta {JobId} ({Kind}).", job.Id, job.Kind);
            }
        }
    }
}
