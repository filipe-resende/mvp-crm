using CrmApp.Application.Abstractions.Services;
using Microsoft.IdentityModel.JsonWebTokens;

namespace CrmApp.Api.Infrastructure;

/// <summary>Lê o usuário autenticado a partir da claim "sub" do JWT da requisição.</summary>
internal sealed class CurrentUser(IHttpContextAccessor accessor) : ICurrentUser
{
    public string? Id => accessor.HttpContext?.User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;

    public bool IsAuthenticated => accessor.HttpContext?.User.Identity?.IsAuthenticated ?? false;
}
