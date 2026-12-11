using System.Text.Json.Serialization;
using CrmApp.Api.Infrastructure;
using CrmApp.Application;
using CrmApp.Application.Abstractions.Services;
using CrmApp.Application.Features.Users;
using CrmApp.Infrastructure;
using CrmApp.Infrastructure.Security;
using CrmApp.Workers;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.IdentityModel.Tokens;
using Scalar.AspNetCore;

// Seed do db.json só sob pedido: "dotnet run -- --seed" (ou Seed__Enabled=true). Sem o parâmetro, a API só aplica as
// migrations e nunca cria dados de exemplo.
var seedRequested = args.Contains("--seed", StringComparer.OrdinalIgnoreCase);
var builder = WebApplication.CreateBuilder(args.Where(a => !a.Equals("--seed", StringComparison.OrdinalIgnoreCase)).ToArray());

builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration);
builder.Services.AddWorkers(builder.Configuration);

// Autenticação JWT Bearer: toda rota exige token, exceto as marcadas com [AllowAnonymous].
var jwt = builder.Configuration.GetSection(JwtOptions.SectionName).Get<JwtOptions>() ?? new JwtOptions();
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(o =>
    {
        o.MapInboundClaims = false;
        o.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwt.Issuer,
            ValidateAudience = true,
            ValidAudience = jwt.Audience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = jwt.GetSecurityKey(),
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(30),
            NameClaimType = "name",
            RoleClaimType = "role",
        };
        // Carimbo de segurança (troca de senha encerra as outras sessões) e troca de senha pendente.
        o.Events = new JwtBearerEvents { OnTokenValidated = SessionSecurity.ValidateTokenAsync };
    });
builder.Services.AddAuthorizationBuilder()
    .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());
builder.Services.AddHttpContextAccessor();
builder.Services.Configure<LoginLockoutOptions>(builder.Configuration.GetSection(LoginLockoutOptions.SectionName));
builder.Services.AddLoginRateLimit(builder.Configuration);
builder.Services.AddScoped<ICurrentUser, CurrentUser>();

builder.Services.AddControllers()
    .AddJsonOptions(o => o.JsonSerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.Never);
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
builder.Services.AddOpenApi(o =>
{
    o.AddSchemaTransformer<OptionalSchemaTransformer>();
    o.AddDocumentTransformer<BearerSecuritySchemeTransformer>();
});

const string WebCorsPolicy = "crm-web";
builder.Services.AddCors(o => o.AddPolicy(WebCorsPolicy, p => p
    .WithOrigins(builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [])
    .AllowAnyHeader()
    .AllowAnyMethod()));

var app = builder.Build();

app.UseExceptionHandler();
app.UseStatusCodePages();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi().AllowAnonymous();
    app.MapScalarApiReference(o => o.WithTitle("CRM App API")).AllowAnonymous();

    // Swagger UI em /swagger, lendo o mesmo documento do MapOpenApi. Fica antes de UseAuthentication/
    // UseAuthorization: o middleware serve a página direto, sem passar pela política que exige token.
    app.UseSwaggerUI(o =>
    {
        o.SwaggerEndpoint("/openapi/v1.json", "CRM App API v1");
        o.DocumentTitle = "CRM App API — Swagger";
        o.EnablePersistAuthorization(); // mantém o Bearer do "Authorize" ao recarregar a página
    });
}

app.UseCors(WebCorsPolicy);
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.UsePasswordChangeGate();
app.MapControllers();

if (app.Configuration.GetValue("Database:ApplyMigrationsOnStartup", false))
{
    // Seed:Enabled (ou --seed) = dados de exemplo completos; Seed:Base = cadastros e configurações únicas, sem exemplos;
    // Seed:DevUsers = logins de teste (@mvpcrm.dev). Todos leem o Seed:DbJsonPath.
    var seedPath = app.Configuration["Seed:DbJsonPath"];
    await app.Services.InitializeDatabaseAsync(
        string.IsNullOrWhiteSpace(seedPath) ? null : Path.GetFullPath(seedPath, app.Environment.ContentRootPath),
        fullSeed: seedRequested || app.Configuration.GetValue("Seed:Enabled", false),
        baseSeed: app.Configuration.GetValue("Seed:Base", false),
        devUsers: app.Configuration.GetValue("Seed:DevUsers", false),
        devUsersMustChangePassword: app.Configuration.GetValue("Seed:DevUsersMustChangePassword", false));
}

app.Run();

public partial class Program;
