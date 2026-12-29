using CrmApp.Application.Features.LeadDistribution;
using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Features.Accounts;
using CrmApp.Application.Features.InviteCodes;
using CrmApp.Application.Features.CaixaSettings;
using CrmApp.Application.Features.MetaAds;
using CrmApp.Application.Features.RouletteDays;
using Microsoft.AspNetCore.Mvc;

namespace CrmApp.Api.Controllers;

[ApiController]
[Route("api/accounts")]
[Tags("Equipe")]
public sealed class AccountsController(ISender sender) : ControllerBase
{
    /// <summary>
    /// Contas visíveis ao usuário (todas, a equipe do gerente ou a própria conta). Filtros: status, role, managerId.
    /// </summary>
    [HttpGet]
    public Task<IReadOnlyList<AccountDto>> List([FromQuery] string? status, [FromQuery] string? role,
        [FromQuery] string? managerId, CancellationToken ct) =>
        sender.Send(new GetAccountsQuery(status, role, managerId), ct);

    [HttpGet("{id}")]
    public Task<AccountDto> GetById(string id, CancellationToken ct) => sender.Send(new GetAccountByIdQuery(id), ct);

    /// <summary>Adiciona membro manualmente (status padrão "ativo").</summary>
    [HttpPost]
    [ProducesResponseType<AccountDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<AccountDto>> Create(CreateAccountCommand command, CancellationToken ct)
    {
        var created = await sender.Send(command, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    /// <summary>Aprovar/reprovar/suspender (status), redefinição de senha (passwordResetRequestedAt) e dados.</summary>
    [HttpPatch("{id}")]
    public Task<AccountDto> Update(string id, UpdateAccountCommand body, CancellationToken ct) =>
        sender.Send(body with { Id = id }, ct);

    [HttpDelete("{id}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(string id, CancellationToken ct)
    {
        await sender.Send(new DeleteAccountCommand(id), ct);
        return NoContent();
    }
}

[ApiController]
[Route("api/inviteCodes")]
[Tags("Equipe")]
public sealed class InviteCodesController(ISender sender) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<InviteCodeDto>> List(CancellationToken ct) => sender.Send(new GetInviteCodesQuery(), ct);

    [HttpPost]
    [ProducesResponseType<InviteCodeDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<InviteCodeDto>> Create(CreateInviteCodeCommand command, CancellationToken ct)
    {
        var created = await sender.Send(command, ct);
        return Created($"/api/inviteCodes/{created.Id}", created);
    }

    /// <summary>Revogar (revokedAt) ou ajustar usos/limite.</summary>
    [HttpPatch("{id}")]
    public Task<InviteCodeDto> Update(string id, UpdateInviteCodeCommand body, CancellationToken ct) =>
        sender.Send(body with { Id = id }, ct);
}

[ApiController]
[Route("api/rouletteDays")]
[Tags("Configurações")]
public sealed class RouletteDaysController(ISender sender) : ControllerBase
{
    /// <summary>Roletas da equipe (uma por data). Filtros: date (yyyy-MM-dd), managerId (quem vê todas as equipes).</summary>
    [HttpGet]
    public Task<IReadOnlyList<RouletteDayDto>> List([FromQuery] DateOnly? date, [FromQuery] string? managerId,
        CancellationToken ct) =>
        sender.Send(new GetRouletteDaysQuery(date, managerId), ct);

    [HttpGet("{id}")]
    public Task<RouletteDayDto> GetById(string id, CancellationToken ct) => sender.Send(new GetRouletteDayByIdQuery(id), ct);

    [HttpPost]
    [ProducesResponseType<RouletteDayDto>(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<RouletteDayDto>> Create(CreateRouletteDayCommand command, CancellationToken ct)
    {
        var created = await sender.Send(command, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    /// <summary>Altera corretores, índice da fila e contagem distribuída.</summary>
    [HttpPatch("{id}")]
    public Task<RouletteDayDto> Update(string id, UpdateRouletteDayCommand body, CancellationToken ct) =>
        sender.Send(body with { Id = id }, ct);

    /// <summary>
    /// "Distribuir leads" (<c>kind=distribuir</c>) ou "Redistribuir leads" (<c>kind=redistribuir</c>): entra na fila e
    /// responde na hora (202); o serviço em segundo plano entrega os leads de Encaminhar sem corretor aos corretores
    /// livres. Acompanhe em <c>GET /api/rouletteDays/jobs/{jobId}</c>.
    /// </summary>
    [HttpPost("{id}/jobs")]
    [ProducesResponseType<RouletteJobDto>(StatusCodes.Status202Accepted)]
    public async Task<ActionResult<RouletteJobDto>> RequestJob(string id, [FromQuery] string kind, CancellationToken ct)
    {
        var job = await sender.Send(new RequestRouletteJobCommand(id, kind), ct);
        return Accepted($"/api/rouletteDays/jobs/{job.Id}", job);
    }

    [HttpGet("jobs/{jobId}")]
    public Task<RouletteJobDto> GetJob(string jobId, CancellationToken ct) => sender.Send(new GetRouletteJobQuery(jobId), ct);
}

[ApiController]
[Route("api/metaAdsSettings")]
[Tags("Configurações")]
public sealed class MetaAdsSettingsController(ISender sender) : ControllerBase
{
    [HttpGet]
    /// <summary>Configuração da equipe do usuário; gerente regional, diretor e superadmin escolhem com managerId.</summary>
    public Task<MetaAdsSettingsDto> Get([FromQuery] string? managerId, CancellationToken ct) =>
        sender.Send(new GetMetaAdsSettingsQuery(managerId), ct);

    [HttpPatch]
    public Task<MetaAdsSettingsDto> Update(UpdateMetaAdsSettingsCommand body, CancellationToken ct) => sender.Send(body, ct);

    /// <summary>
    /// Planilhas configuradas que o usuário vê (a da equipe dele, ou todas para quem vê todas as equipes), com o nome
    /// de cada uma no Google: o título acima da tabela do Armazenamento.
    /// </summary>
    [HttpGet("sheets")]
    public Task<IReadOnlyList<TeamSheetSummaryDto>> Sheets(CancellationToken ct) => sender.Send(new GetTeamSheetsQuery(), ct);

    /// <summary>
    /// Apaga os leads importados da planilha (o botão "Excluir leads" do Armazenamento). A planilha continua sendo lida: só
    /// os leads novos entram. Gerente: só as da equipe dele. Devolve quantos leads foram apagados.
    /// </summary>
    [HttpDelete("sheets/{sheetId}/leads")]
    public async Task<DeletedSheetLeadsResponse> DeleteSheetLeads(string sheetId, CancellationToken ct) =>
        new(await sender.Send(new DeleteSheetLeadsCommand(sheetId), ct));

    /// <summary>
    /// Planilhas que chegaram por compartilhamento com a service account (verificadas no Google Drive a cada ciclo):
    /// as que esperam a equipe e as ligadas nos últimos 7 dias. Gerente vê as da equipe dele e as sem equipe.
    /// </summary>
    [HttpGet("receivedSheets")]
    public Task<ReceivedSheetsDto> ReceivedSheets(CancellationToken ct) => sender.Send(new GetReceivedSheetsQuery(), ct);

    /// <summary>
    /// Usa a planilha recebida na equipe (gerente: a dele; quem vê todas informa managerId, ou allTeams = true para deixar
    /// a planilha com o regional, com os leads sem equipe) e sincroniza na hora.
    /// </summary>
    [HttpPost("receivedSheets/{id}/link")]
    public Task<ReceivedSheetDto> LinkReceivedSheet(string id, LinkReceivedSheetBody? body, CancellationToken ct) =>
        sender.Send(new LinkReceivedSheetCommand(id, body?.ManagerId, body?.AllTeams ?? false), ct);

    /// <summary>Descarta a planilha recebida (não é de leads).</summary>
    [HttpPost("receivedSheets/{id}/discard")]
    public Task<ReceivedSheetDto> DiscardReceivedSheet(string id, CancellationToken ct) =>
        sender.Send(new DiscardReceivedSheetCommand(id), ct);

    /// <summary>
    /// Testar Conexão: abre a planilha (`sheetId`) com a chave da service account instalada no servidor e confere as
    /// abas ativas e o cabeçalho. Sempre 200; o resultado vem em `success` e `message`.
    /// </summary>
    [HttpPost("test")]
    public Task<MetaAdsConnectionTestDto> Test([FromQuery] string? managerId, CancellationToken ct) =>
        sender.Send(new TestMetaAdsConnectionCommand(managerId), ct);
}

/// <summary>Parâmetros Caixa (Gerente): taxas, percentuais e faixas do MCMV usados pelo montador de propostas.</summary>
[ApiController]
[Route("api/caixaSettings")]
[Tags("Propostas comerciais")]
public sealed class CaixaSettingsController(ISender sender) : ControllerBase
{
    [HttpGet]
    public Task<CaixaSettingsDto> Get(CancellationToken ct) => sender.Send(new GetCaixaSettingsQuery(), ct);

    [HttpPut]
    public Task<CaixaSettingsDto> Update(UpdateCaixaSettingsCommand body, CancellationToken ct) => sender.Send(body, ct);
}

/// <summary>Equipe escolhida ao usar uma planilha recebida (só para quem vê todas as equipes).</summary>
public sealed record LinkReceivedSheetBody(string? ManagerId, bool? AllTeams = null);

public sealed record DeletedSheetLeadsResponse(int DeletedLeads);
