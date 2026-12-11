using CrmApp.Infrastructure.Persistence;
using CrmApp.Infrastructure.Persistence.Seed;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Time.Testing;

namespace CrmApp.IntegrationTests.Infrastructure;

/// <summary>
/// Sobe a API inteira (rotas, autenticação JWT, validação, handlers, UnitOfWork) em memória: o SQL Server é trocado
/// pelo banco em memória do EF Core, o relógio é fixo (<see cref="Clock"/>) e a automação de leads em segundo plano fica
/// desligada (os testes disparam os comandos quando querem). O banco começa com a carga base do <c>db.json</c> e os
/// logins de teste (<c>@mvpcrm.dev</c>, senha <c>demo1234</c>). Cada fábrica tem o próprio banco.
/// </summary>
public sealed class CrmApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    /// <summary>Hoje nos testes: quarta, 10/12/2026, 10h em Brasília.</summary>
    public static readonly DateTimeOffset Today = new(2026, 12, 10, 10, 0, 0, TimeSpan.FromHours(-3));

    private readonly string _databaseName = $"crm-tests-{Guid.NewGuid()}";

    public FakeTimeProvider Clock { get; } = CreateClock();

    private static FakeTimeProvider CreateClock()
    {
        var clock = new FakeTimeProvider(Today);
        clock.SetLocalTimeZone(TimeZoneInfo.CreateCustomTimeZone("Brasilia", TimeSpan.FromHours(-3), "Brasilia", "Brasilia"));
        return clock;
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:CrmDatabase", "Server=nao-usado-nos-testes");
        builder.UseSetting("Database:ApplyMigrationsOnStartup", "false");
        builder.UseSetting("LeadAutomation:Enabled", "false");
        builder.UseSetting("Jwt:SigningKey", "chave-dos-testes-de-integracao-com-mais-de-32-bytes");
        // Os testes fazem muitos logins seguidos do mesmo "IP": o limite por IP é testado à parte (SecurityTests).
        builder.UseSetting("Security:LoginRateLimit:PermitPerMinute", "10000");

        builder.ConfigureTestServices(services =>
        {
            // Troca o SQL Server pelo banco em memória.
            services.RemoveAll<DbContextOptions<CrmDbContext>>();
            services.RemoveAll(typeof(IDbContextOptionsConfiguration<CrmDbContext>));
            services.AddDbContext<CrmDbContext>(options => options
                .UseInMemoryDatabase(_databaseName)
                .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning)));

            services.RemoveAll<TimeProvider>();
            services.AddSingleton<TimeProvider>(Clock);

            // O token é emitido no relógio dos testes: a validade também é conferida nele (e não no relógio real).
            services.PostConfigure<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme, o =>
                o.TokenValidationParameters.LifetimeValidator = (notBefore, expires, _, _) =>
                {
                    var now = Clock.GetUtcNow().UtcDateTime;
                    return (notBefore is null || notBefore <= now.AddSeconds(30)) && (expires is null || expires > now);
                });
        });
    }

    public async Task InitializeAsync()
    {
        await using var scope = Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<DbJsonSeeder>()
            .SeedBaseAsync(FindDbJson(), catalogs: true, devUsers: true);
    }

    async Task IAsyncLifetime.DisposeAsync() => await DisposeAsync();

    /// <summary>Roda algo com os serviços da API (ex.: um comando do worker ou conferir o banco).</summary>
    public async Task<T> WithScopeAsync<T>(Func<IServiceProvider, Task<T>> action)
    {
        await using var scope = Services.CreateAsyncScope();
        return await action(scope.ServiceProvider);
    }

    /// <summary>O <c>crm-web/db.json</c> do repositório (a mesma carga que a API usa).</summary>
    private static string FindDbJson()
    {
        for (var dir = new DirectoryInfo(AppContext.BaseDirectory); dir is not null; dir = dir.Parent)
        {
            var candidate = Path.Combine(dir.FullName, "crm-web", "db.json");
            if (File.Exists(candidate)) return candidate;
        }
        throw new FileNotFoundException("crm-web/db.json não encontrado acima da pasta dos testes.");
    }
}
