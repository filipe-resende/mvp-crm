using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Features.LeadHistory;
using CrmApp.Application.Features.LeadImports;
using CrmApp.Application.Features.Leads;
using Microsoft.AspNetCore.Mvc;

namespace CrmApp.Api.Controllers;

[ApiController]
[Route("api/leads")]
[Tags("Leads")]
public sealed class LeadsController(ISender sender) : ControllerBase
{
    /// <summary>
    /// Lista os leads visíveis ao usuário: gerente regional, diretor e superadmin veem todas as equipes; gerente, a
    /// dele; corretor, os encaminhados a ele. Filtros opcionais: stageId, originId, brokerId, managerId (equipe).
    /// </summary>
    [HttpGet]
    public Task<IReadOnlyList<LeadDto>> List([FromQuery] string? stageId, [FromQuery] string? originId,
        [FromQuery] string? brokerId, [FromQuery] string? managerId, CancellationToken ct) =>
        sender.Send(new GetLeadsQuery(stageId, originId, brokerId, managerId), ct);

    /// <summary>
    /// Quadro do pipeline paginado por coluna: sem stageId, a primeira página (10) de cada etapa; com stageId, a
    /// página skip/take daquela etapa. Filtros do quadro: brokerId (ou "unassigned"), originId, sourcePageId (ou
    /// "none"), incomeRangeId, typologyId, temperatures e awareness (separados por vírgula), createdFrom/createdTo
    /// (aaaa-mm-dd), managerId e, para o corretor, scope ("mine" ou "forwarded"). Gerente: a equipe dele; gerente
    /// regional: só os leads sem equipe (os dele), a não ser que peça uma equipe; diretor e superadmin: todos.
    /// </summary>
    [HttpGet("board")]
    public Task<IReadOnlyList<LeadBoardColumnDto>> Board([FromQuery] GetLeadBoardQuery query, CancellationToken ct) =>
        sender.Send(query, ct);

    /// <summary>Ofertas abertas da roleta para o corretor logado (alerta de lead novo; vencem em 1 min).</summary>
    [HttpGet("offers")]
    public Task<IReadOnlyList<LeadDto>> MyOffers(CancellationToken ct) => sender.Send(new GetMyLeadOffersQuery(), ct);

    /// <summary>"Iniciar atendimento": o lead oferecido passa a ser do corretor e vai para Tentativa de Contato.</summary>
    [HttpPost("{id}/accept")]
    public Task<LeadDto> AcceptOffer(string id, CancellationToken ct) => sender.Send(new AcceptLeadOfferCommand(id), ct);

    /// <summary>"Passar para o próximo": recusa a oferta; a roleta oferece o lead a outro corretor.</summary>
    [HttpPost("{id}/decline")]
    public async Task<IActionResult> DeclineOffer(string id, CancellationToken ct)
    {
        await sender.Send(new DeclineLeadOfferCommand(id), ct);
        return NoContent();
    }

    [HttpGet("{id}")]
    public Task<LeadDto> GetById(string id, CancellationToken ct) => sender.Send(new GetLeadByIdQuery(id), ct);

    /// <summary>
    /// Passagem do lead pelos corretores: a quem a roleta ofereceu, quem aceitou, até onde cada um levou o lead e se
    /// ele voltou para a fila ou passou adiante. Só gerente e gerente regional.
    /// </summary>
    [HttpGet("{id}/broker-history")]
    public Task<IReadOnlyList<LeadBrokerPassageDto>> BrokerHistory(string id, CancellationToken ct) =>
        sender.Send(new GetLeadBrokerHistoryQuery(id), ct);

    [HttpPost]
    [ProducesResponseType<LeadDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<LeadDto>> Create(CreateLeadCommand command, CancellationToken ct)
    {
        var lead = await sender.Send(command, ct);
        return CreatedAtAction(nameof(GetById), new { id = lead.Id }, lead);
    }

    /// <summary>Atualização parcial: mover de etapa, atribuir corretor, trocar origem, editar dados.</summary>
    [HttpPatch("{id}")]
    public Task<LeadDto> Update(string id, UpdateLeadCommand body, CancellationToken ct) =>
        sender.Send(body with { Id = id }, ct);

    [HttpDelete("{id}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(string id, CancellationToken ct)
    {
        await sender.Send(new DeleteLeadCommand(id), ct);
        return NoContent();
    }
}

[ApiController]
[Route("api/leadHistory")]
[Tags("Leads")]
public sealed class LeadHistoryController(ISender sender) : ControllerBase
{
    /// <summary>Base histórica (relatórios). Filtros: brokerId, originId, stageId, createdFrom, createdTo.</summary>
    [HttpGet]
    public Task<IReadOnlyList<LeadHistoryDto>> List([FromQuery] string? brokerId, [FromQuery] string? originId,
        [FromQuery] string? stageId, [FromQuery] DateTimeOffset? createdFrom, [FromQuery] DateTimeOffset? createdTo,
        CancellationToken ct) =>
        sender.Send(new GetLeadHistoryQuery(brokerId, originId, stageId, createdFrom, createdTo), ct);
}

[ApiController]
[Route("api/leadImports")]
[Tags("Importação")]
public sealed class LeadImportsController(ISender sender) : ControllerBase
{
    /// <summary>Importações, da mais recente para a mais antiga.</summary>
    [HttpGet]
    public Task<IReadOnlyList<LeadImportDto>> List(CancellationToken ct) => sender.Send(new GetLeadImportsQuery(), ct);

    /// <summary>Uma importação, com o status e o registro do processamento (a tela acompanha a sincronização por aqui).</summary>
    [HttpGet("{id}")]
    public Task<LeadImportDto> GetById(string id, CancellationToken ct) => sender.Send(new GetLeadImportQuery(id), ct);

    /// <summary>Registra uma solicitação de importação (status "pendente").</summary>
    [HttpPost]
    [ProducesResponseType<LeadImportDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<LeadImportDto>> Create(CreateLeadImportCommand command, CancellationToken ct)
    {
        var created = await sender.Send(command, ct);
        return Created($"/api/leadImports/{created.Id}", created);
    }

    /// <summary>
    /// Envia uma planilha (.xlsx ou .csv, até 10 MB; multipart, campo "file") e cria os leads na hora; devolve a
    /// importação concluída com o resumo (criados, duplicados, inválidos).
    /// </summary>
    [HttpPost("spreadsheet")]
    [RequestSizeLimit(11 * 1024 * 1024)]
    [ProducesResponseType<LeadImportDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<LeadImportDto>> UploadSpreadsheet(IFormFile file, [FromForm] string requestedBy,
        [FromForm] string? managerId, CancellationToken ct)
    {
        await using var content = file.OpenReadStream();
        var created = await sender.Send(
            new UploadLeadSpreadsheetCommand(file.FileName, file.Length, content, requestedBy, managerId), ct);
        return Created($"/api/leadImports/{created.Id}", created);
    }
}
