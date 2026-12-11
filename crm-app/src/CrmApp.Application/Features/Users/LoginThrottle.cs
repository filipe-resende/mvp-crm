using System.Collections.Concurrent;
using CrmApp.Application.Common;
using Microsoft.Extensions.Options;

namespace CrmApp.Application.Features.Users;

/// <summary>Bloqueio por e-mail depois de senhas erradas seguidas (seção "Security:LoginLockout").</summary>
public sealed class LoginLockoutOptions
{
    public const string SectionName = "Security:LoginLockout";

    /// <summary>Senhas erradas seguidas, dentro de <see cref="LockoutMinutes"/>, que bloqueiam o e-mail.</summary>
    public int MaxFailures { get; set; } = 5;

    /// <summary>Janela de contagem das falhas e duração do bloqueio.</summary>
    public int LockoutMinutes { get; set; } = 15;
}

/// <summary>
/// Conta as senhas erradas por e-mail e bloqueia o login por alguns minutos. Complementa o limite por IP da API: barra
/// quem tenta muitas senhas de uma mesma conta a partir de vários IPs. Conta também e-mails inexistentes, para o
/// bloqueio não revelar quais e-mails têm login. Fica em memória: reiniciar a API zera as contagens.
/// </summary>
public sealed class LoginThrottle(IOptions<LoginLockoutOptions> options, TimeProvider clock)
{
    /// <summary>Acima disso, as entradas vencidas são descartadas (e-mails aleatórios não enchem a memória).</summary>
    private const int PruneThreshold = 10_000;

    private readonly ConcurrentDictionary<string, Entry> _entries = new(StringComparer.Ordinal);

    private sealed record Entry(int Failures, DateTimeOffset WindowStart, DateTimeOffset? LockedUntil);

    /// <summary>Lança <see cref="TooManyRequestsException"/> se o e-mail estiver bloqueado.</summary>
    public void EnsureAllowed(string email)
    {
        var now = clock.GetUtcNow();
        if (_entries.TryGetValue(email, out var entry) && entry.LockedUntil is { } until && until > now)
            throw new TooManyRequestsException(
                "Muitas tentativas de login com senha errada. Aguarde alguns minutos e tente de novo.", until - now);
    }

    public void RegisterFailure(string email)
    {
        var now = clock.GetUtcNow();
        var window = TimeSpan.FromMinutes(Math.Max(1, options.Value.LockoutMinutes));
        var maxFailures = Math.Max(1, options.Value.MaxFailures);

        _entries.AddOrUpdate(email,
            _ => Next(new Entry(0, now, null)),
            (_, current) => Next(current.WindowStart + window <= now || current.LockedUntil <= now
                ? new Entry(0, now, null)
                : current));

        if (_entries.Count > PruneThreshold) Prune(now, window);
        return;

        Entry Next(Entry e)
        {
            var failures = e.Failures + 1;
            return new Entry(failures, e.WindowStart, failures >= maxFailures ? now + window : null);
        }
    }

    public void RegisterSuccess(string email) => _entries.TryRemove(email, out _);

    private void Prune(DateTimeOffset now, TimeSpan window)
    {
        foreach (var (key, entry) in _entries)
        {
            if (entry.WindowStart + window <= now && (entry.LockedUntil is null || entry.LockedUntil <= now))
                _entries.TryRemove(key, out _);
        }
    }
}
