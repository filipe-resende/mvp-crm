using System.Threading.RateLimiting;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Domain.Entities;
using CrmApp.Infrastructure.Security;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.JsonWebTokens;

namespace CrmApp.Api.Infrastructure;

/// <summary>Limite de tentativas de login por IP (seção "Security:LoginRateLimit").</summary>
public sealed class LoginRateLimitOptions
{
    public const string SectionName = "Security:LoginRateLimit";

    /// <summary>Tentativas de login por minuto vindas de um mesmo IP.</summary>
    public int PermitPerMinute { get; set; } = 10;
}

/// <summary>Rotas liberadas enquanto o usuário ainda precisa trocar a senha (ver <see cref="SessionSecurity"/>).</summary>
[AttributeUsage(AttributeTargets.Method | AttributeTargets.Class)]
public sealed class AllowWhilePasswordChangePendingAttribute : Attribute;

/// <summary>
/// Proteções da sessão: limite de logins por IP, validação do carimbo de segurança de cada token e o bloqueio das rotas
/// enquanto a senha definida por outra pessoa não for trocada.
/// </summary>
internal static class SessionSecurity
{
    public const string LoginRateLimitPolicy = "login";
    public const string PasswordChangeRequiredCode = "password-change-required";
    private const string MustChangePasswordItem = "crm:must-change-password";

    /// <summary>
    /// IP do visitante. Atrás da Cloudflare, vem no cabeçalho <c>CF-Connecting-IP</c> (a Cloudflare sobrescreve o
    /// valor enviado pelo cliente, e o firewall da VM só aceita conexões da Cloudflare); sem ele, o IP da conexão.
    /// </summary>
    public static string ClientIp(HttpContext context)
    {
        var cloudflare = context.Request.Headers["CF-Connecting-IP"].ToString();
        return !string.IsNullOrWhiteSpace(cloudflare)
            ? cloudflare.Trim()
            : context.Connection.RemoteIpAddress?.ToString() ?? "desconhecido";
    }

    public static IServiceCollection AddLoginRateLimit(this IServiceCollection services, IConfiguration configuration)
    {
        services.Configure<LoginRateLimitOptions>(configuration.GetSection(LoginRateLimitOptions.SectionName));
        return services.AddRateLimiter(o =>
        {
            o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            o.AddPolicy(LoginRateLimitPolicy, context =>
            {
                var permit = context.RequestServices.GetRequiredService<Microsoft.Extensions.Options.IOptions<LoginRateLimitOptions>>()
                    .Value.PermitPerMinute;
                return RateLimitPartition.GetFixedWindowLimiter(ClientIp(context), _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = Math.Max(1, permit),
                    Window = TimeSpan.FromMinutes(1),
                    QueueLimit = 0,
                });
            });
            o.OnRejected = async (rejected, cancellationToken) =>
            {
                var retryAfter = rejected.Lease.TryGetMetadata(MetadataName.RetryAfter, out var wait) ? wait : TimeSpan.FromMinutes(1);
                rejected.HttpContext.Response.Headers.RetryAfter = ((int)Math.Ceiling(retryAfter.TotalSeconds)).ToString();
                await WriteProblemAsync(rejected.HttpContext, StatusCodes.Status429TooManyRequests, "Muitas tentativas.",
                    "Muitas tentativas de login a partir desta rede. Aguarde um minuto e tente de novo.");
            };
        });
    }

    /// <summary>
    /// Depois da assinatura e da validade: o usuário do token ainda existe e o carimbo de segurança é o atual (troca de
    /// senha encerra as outras sessões). Marca a requisição quando o usuário ainda precisa trocar a senha.
    /// </summary>
    public static async Task ValidateTokenAsync(TokenValidatedContext context)
    {
        var userId = context.Principal?.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;
        var stamp = context.Principal?.FindFirst(JwtOptions.SecurityStampClaim)?.Value;
        if (string.IsNullOrEmpty(userId) || string.IsNullOrEmpty(stamp))
        {
            context.Fail("Token sem usuário ou carimbo de segurança.");
            return;
        }

        var db = context.HttpContext.RequestServices.GetRequiredService<IReadDbContext>();
        var user = await db.Query<User>()
            .Where(u => u.Id == userId)
            .Select(u => new { u.SecurityStamp, u.MustChangePassword })
            .FirstOrDefaultAsync(context.HttpContext.RequestAborted);

        if (user is null || user.SecurityStamp != stamp)
        {
            context.Fail("Sessão encerrada: a senha foi trocada ou o usuário não existe mais.");
            return;
        }

        if (user.MustChangePassword) context.HttpContext.Items[MustChangePasswordItem] = true;
    }

    /// <summary>
    /// Enquanto a senha não for trocada, só as rotas com <see cref="AllowWhilePasswordChangePendingAttribute"/>
    /// respondem; as demais devolvem 403 com <c>code = password-change-required</c>.
    /// </summary>
    public static IApplicationBuilder UsePasswordChangeGate(this IApplicationBuilder app) => app.Use(async (context, next) =>
    {
        if (context.Items.ContainsKey(MustChangePasswordItem) &&
            context.GetEndpoint()?.Metadata.GetMetadata<AllowWhilePasswordChangePendingAttribute>() is null)
        {
            await WriteProblemAsync(context, StatusCodes.Status403Forbidden, "Troca de senha obrigatória.",
                "Troque a sua senha para continuar usando o sistema.", PasswordChangeRequiredCode);
            return;
        }

        await next(context);
    });

    private static async Task WriteProblemAsync(HttpContext context, int status, string title, string detail, string? code = null)
    {
        context.Response.StatusCode = status;
        var problem = new ProblemDetails { Status = status, Title = title, Detail = detail };
        if (code is not null) problem.Extensions["code"] = code;
        await context.RequestServices.GetRequiredService<IProblemDetailsService>()
            .WriteAsync(new ProblemDetailsContext { HttpContext = context, ProblemDetails = problem });
    }
}
