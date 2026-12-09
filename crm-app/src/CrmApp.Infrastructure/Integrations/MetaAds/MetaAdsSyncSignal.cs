using CrmApp.Application.Abstractions.Services;

namespace CrmApp.Infrastructure.Integrations.MetaAds;

/// <summary>
/// Sinal em memória entre a API e o serviço de sincronização (mesmo processo). Vários pedidos seguidos antes do
/// próximo ciclo viram um só.
/// </summary>
internal sealed class MetaAdsSyncSignal : IMetaAdsSyncSignal, IDisposable
{
    private readonly SemaphoreSlim _pending = new(0, 1);

    public void Request()
    {
        try
        {
            _pending.Release();
        }
        catch (SemaphoreFullException)
        {
            // Já há um pedido aguardando o próximo ciclo.
        }
    }

    public Task WaitAsync(TimeSpan timeout, CancellationToken cancellationToken) =>
        _pending.WaitAsync(timeout, cancellationToken);

    public void Dispose() => _pending.Dispose();
}
