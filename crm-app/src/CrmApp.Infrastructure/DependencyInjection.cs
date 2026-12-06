using System.Text;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Abstractions.Services;
using CrmApp.Infrastructure.Persistence;
using CrmApp.Infrastructure.Persistence.Seed;
using CrmApp.Infrastructure.Security;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace CrmApp.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("CrmDatabase")
                               ?? throw new InvalidOperationException("ConnectionStrings:CrmDatabase não configurada.");

        services.AddDbContext<CrmDbContext>(options => options.UseSqlServer(connectionString, sql =>
        {
            sql.MigrationsAssembly(typeof(CrmDbContext).Assembly.FullName);
            sql.UseQuerySplittingBehavior(QuerySplittingBehavior.SplitQuery);
        }));

        services.AddScoped<IUnitOfWork, UnitOfWork>();
        services.AddScoped<IReadDbContext, ReadDbContext>();
        services.AddSingleton<IPasswordHasher, Pbkdf2PasswordHasher>();
        services.AddOptions<JwtOptions>()
            .Bind(configuration.GetSection(JwtOptions.SectionName))
            .Validate(o => Encoding.UTF8.GetByteCount(o.SigningKey) >= 32,
                "Jwt:SigningKey deve ter pelo menos 32 bytes (defina via variável de ambiente Jwt__SigningKey).")
            .Validate(o => o.ExpirationMinutes > 0, "Jwt:ExpirationMinutes deve ser maior que zero.")
            .ValidateOnStart();
        services.AddSingleton<ITokenService, JwtTokenService>();
        services.AddSingleton(TimeProvider.System);
        services.AddScoped<DbJsonSeeder>();

        return services;
    }

    /// <summary>Aplica as migrations pendentes e, se informado, importa o db.json (somente com o banco vazio).</summary>
    public static async Task InitializeDatabaseAsync(this IServiceProvider services, string? dbJsonSeedPath)
    {
        await using var scope = services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<CrmDbContext>().Database.MigrateAsync();

        if (!string.IsNullOrWhiteSpace(dbJsonSeedPath))
            await scope.ServiceProvider.GetRequiredService<DbJsonSeeder>().SeedAsync(dbJsonSeedPath);
    }
}
