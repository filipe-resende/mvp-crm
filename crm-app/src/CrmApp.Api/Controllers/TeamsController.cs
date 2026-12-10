using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Features.Accounts;
using Microsoft.AspNetCore.Mvc;

namespace CrmApp.Api.Controllers;

[ApiController]
[Route("api/teams")]
[Tags("Equipe")]
public sealed class TeamsController(ISender sender) : ControllerBase
{
    /// <summary>Equipes ativas (gerente dono e nome) para o filtro "Equipe" do Dashboard e dos Relatórios.</summary>
    [HttpGet]
    public Task<IReadOnlyList<TeamDto>> List(CancellationToken ct) => sender.Send(new GetTeamsQuery(), ct);
}
