using System.Text;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Abstractions.Services;
using CrmApp.Infrastructure.Integrations.GoogleSheets;
using CrmApp.Infrastructure.Integrations.Spreadsheets;
using CrmApp.Infrastructure.Integrations.MetaAds;
using CrmApp.Infrastructure.Persistence;
using CrmApp.Infrastructure.Persistence.Seed;
using CrmApp.Infrastructure.Security;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Refit;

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
        services.AddGoogleSheets(configuration);
        services.AddSingleton<ISpreadsheetFileReader, SpreadsheetFileReader>();

        return services;
    }

    /// <summary>
    /// Leitura do Google Sheets (sincronização da planilha do Meta Ads): clientes Refit da OAuth e da Sheets API e a
    /// chave da service account (seção "GoogleSheets"; sem chave, a API sobe e o teste de conexão avisa).
    /// </summary>
    private static void AddGoogleSheets(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<GoogleSheetsOptions>().Bind(configuration.GetSection(GoogleSheetsOptions.SectionName));
        services.AddSingleton<GoogleServiceAccount>();

        services.AddRefitGeneratedClient<IGoogleOAuthApi>(GoogleJsonContext.Default)
            .ConfigureHttpClient((sp, http) =>
            {
                http.BaseAddress = new Uri(sp.GetRequiredService<IOptions<GoogleSheetsOptions>>().Value.OAuthBaseUrl);
                http.Timeout = TimeSpan.FromSeconds(20);
            });
        services.AddRefitGeneratedClient<IGoogleSheetsApi>(GoogleJsonContext.Default)
            .ConfigureHttpClient((sp, http) =>
            {
                http.BaseAddress = new Uri(sp.GetRequiredService<IOptions<GoogleSheetsOptions>>().Value.SheetsBaseUrl);
                http.Timeout = TimeSpan.FromSeconds(20);
            });
        services.AddRefitGeneratedClient<IGoogleDriveApi>(GoogleJsonContext.Default)
            .ConfigureHttpClient((sp, http) =>
            {
                http.BaseAddress = new Uri(sp.GetRequiredService<IOptions<GoogleSheetsOptions>>().Value.DriveBaseUrl);
                http.Timeout = TimeSpan.FromSeconds(20);
            });

        services.AddScoped<IGoogleSheetsReader, GoogleSheetsReader>();
        services.AddSingleton<IMetaAdsSyncSignal, MetaAdsSyncSignal>();
    }

    /// <summary>
    /// Aplica as migrations pendentes e as cargas pedidas a partir do db.json: a completa, com os dados de exemplo
    /// (<paramref name="fullSeed"/>, só com o banco vazio), e depois a base (<paramref name="baseSeed"/>: cadastros e
    /// configurações únicas; <paramref name="devUsers"/>: logins de teste), que só preenche o que estiver vazio.
    /// <paramref name="devUsersMustChangePassword"/>: os logins de teste trocam a senha no primeiro acesso.
    /// </summary>
    public static async Task InitializeDatabaseAsync(this IServiceProvider services, string? dbJsonSeedPath,
        bool fullSeed, bool baseSeed, bool devUsers, bool devUsersMustChangePassword = false)
    {
        await using var scope = services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<CrmDbContext>().Database.MigrateAsync();

        if (!string.IsNullOrWhiteSpace(dbJsonSeedPath))
        {
            var seeder = scope.ServiceProvider.GetRequiredService<DbJsonSeeder>();
            if (fullSeed) await seeder.SeedAsync(dbJsonSeedPath);
            if (baseSeed || devUsers)
                await seeder.SeedBaseAsync(dbJsonSeedPath, baseSeed, devUsers, devUsersMustChangePassword: devUsersMustChangePassword);
        }

        await BackfillLeadEventsAsync(scope.ServiceProvider.GetRequiredService<CrmDbContext>());
    }

    /// <summary>
    /// Leads sem nenhum evento (de antes do registro de eventos ou do seed): ganham a entrada na etapa atual na data de
    /// criação e, com corretor, o "recebido" na data em que o receberam; oferta aberta sem registro ganha o "oferecido".
    /// Assim o Dashboard não começa zerado.
    /// </summary>
    private static Task<int> BackfillLeadEventsAsync(CrmDbContext db) => db.Database.ExecuteSqlRawAsync("""
        INSERT INTO LeadEvents (Id, LeadId, Kind, FromStageId, ToStageId, BrokerId, [At])
        SELECT LEFT(REPLACE(CONVERT(varchar(36), NEWID()), '-', ''), 12), l.Id, 'entrada', NULL, l.StageId, l.BrokerId, l.CreatedAt
        FROM Leads l WHERE NOT EXISTS (SELECT 1 FROM LeadEvents e WHERE e.LeadId = l.Id);

        INSERT INTO LeadEvents (Id, LeadId, Kind, FromStageId, ToStageId, BrokerId, [At])
        SELECT LEFT(REPLACE(CONVERT(varchar(36), NEWID()), '-', ''), 12), l.Id, 'recebido', NULL, l.StageId, l.BrokerId,
               COALESCE(l.AssignedAt, l.CreatedAt)
        FROM Leads l
        WHERE l.BrokerId IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM LeadEvents e WHERE e.LeadId = l.Id AND e.Kind <> 'entrada');

        INSERT INTO LeadEvents (Id, LeadId, Kind, FromStageId, ToStageId, BrokerId, [At])
        SELECT LEFT(REPLACE(CONVERT(varchar(36), NEWID()), '-', ''), 12), l.Id, 'oferecido', l.StageId, l.StageId,
               l.OfferedToBrokerId, COALESCE(l.OfferedAt, l.CreatedAt)
        FROM Leads l
        WHERE l.OfferedToBrokerId IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM LeadEvents e WHERE e.LeadId = l.Id AND e.Kind = 'oferecido'
                          AND e.BrokerId = l.OfferedToBrokerId);
        """);
}
