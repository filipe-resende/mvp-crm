using CrmApp.Domain.Entities;

namespace CrmApp.Application.Abstractions.Services;

/// <summary>
/// Hash de senha de mão única. A senha nunca é armazenada: guarda-se apenas o hash (com salt),
/// e a verificação recalcula o hash da senha informada e compara em tempo constante.
/// </summary>
public interface IPasswordHasher
{
    string Hash(string password);
    bool Verify(string password, string passwordHash);
}

/// <summary>Token de acesso emitido no login.</summary>
public sealed record AccessToken(string Token, DateTimeOffset ExpiresAt);

/// <summary>Emissão de tokens JWT.</summary>
public interface ITokenService
{
    AccessToken CreateAccessToken(User user);
}

/// <summary>Título e abas de uma planilha Google.</summary>
public sealed record SpreadsheetInfo(string Title, IReadOnlyList<string> Tabs);

/// <summary>
/// Planilha que a service account enxerga no Google Drive. <c>SharedByEmail</c> é quem compartilhou (ou o dono, quando
/// o Google não informa quem compartilhou); null quando o Google não informa nenhum dos dois.
/// </summary>
public sealed record SharedSpreadsheet(string Id, string Title, string? SharedByEmail, string? SharedByName);

/// <summary>Falha ao acessar o Google Sheets; <see cref="StatusCode"/> é o HTTP devolvido pelo Google (null = sem resposta).</summary>
public sealed class GoogleSheetsException(string message, int? statusCode = null, Exception? inner = null)
    : Exception(message, inner)
{
    public int? StatusCode { get; } = statusCode;
}

/// <summary>Leitura de planilhas Google com a service account configurada no servidor (chave JSON fora do banco).</summary>
public interface IGoogleSheetsReader
{
    /// <summary>E-mail (<c>client_email</c>) da chave configurada no servidor; null quando não há chave.</summary>
    string? CredentialEmail { get; }

    Task<SpreadsheetInfo> GetSpreadsheetAsync(string sheetId, CancellationToken cancellationToken);

    /// <summary>Primeira linha (cabeçalho) da aba.</summary>
    Task<IReadOnlyList<string>> GetHeaderAsync(string sheetId, string tab, CancellationToken cancellationToken);

    /// <summary>
    /// Todas as linhas (cabeçalho incluído) das abas informadas, numa única chamada ao Google (values:batchGet).
    /// As abas precisam existir na planilha.
    /// </summary>
    Task<IReadOnlyDictionary<string, IReadOnlyList<IReadOnlyList<string>>>> GetRowsAsync(
        string sheetId, IReadOnlyList<string> tabs, CancellationToken cancellationToken);

    /// <summary>
    /// Planilhas Google que a service account enxerga (as compartilhadas com o e-mail dela), pela Google Drive API.
    /// Exige a Drive API ativada no projeto da service account (sem ela, o Google responde 403).
    /// </summary>
    Task<IReadOnlyList<SharedSpreadsheet>> ListSharedSpreadsheetsAsync(CancellationToken cancellationToken);
}

/// <summary>
/// Acorda o serviço de sincronização do Meta Ads antes do próximo ciclo (ex.: "Sincronizar Planilha Agora").
/// </summary>
public interface IMetaAdsSyncSignal
{
    void Request();

    /// <summary>Espera o próximo pedido ou o fim do intervalo, o que vier primeiro.</summary>
    Task WaitAsync(TimeSpan timeout, CancellationToken cancellationToken);
}

/// <summary>Usuário autenticado na requisição atual (claim "sub" do JWT).</summary>
public interface ICurrentUser
{
    string? Id { get; }
    bool IsAuthenticated { get; }
}

/// <summary>Uma aba de planilha enviada pelo usuário: nome e linhas (células como texto, na ordem das colunas).</summary>
public sealed record SpreadsheetTab(string Name, IReadOnlyList<IReadOnlyList<string>> Rows);

/// <summary>Arquivo que não é uma planilha .xlsx/.csv legível.</summary>
public sealed class SpreadsheetFormatException(string message) : Exception(message);

/// <summary>Leitura de planilhas enviadas no upload de "Importar Leads" (.xlsx com todas as abas, ou .csv).</summary>
public interface ISpreadsheetFileReader
{
    /// <exception cref="SpreadsheetFormatException">Arquivo corrompido ou de outro formato.</exception>
    IReadOnlyList<SpreadsheetTab> Read(string fileName, Stream content);
}

/// <summary>Tipos de tarefa da Roleta do Dia pedidos na tela.</summary>
public static class RouletteJobKinds
{
    public const string Distribute = "distribuir";
    public const string Redistribute = "redistribuir";
}

/// <summary>Resultado de uma tarefa da roleta: leads entregues e os que ficaram na fila (sem corretor livre).</summary>
public sealed record RouletteJobResult(int Distributed, int Waiting);

/// <summary>Tarefa da roleta em segundo plano (em memória: some ao reiniciar a API). Status: pendente, processando,
/// concluido ou erro.</summary>
public sealed class RouletteJob(string id, string dayId, string kind, string? managerId, DateTimeOffset requestedAt)
{
    public string Id { get; } = id;
    public string DayId { get; } = dayId;
    public string Kind { get; } = kind;
    public string? ManagerId { get; } = managerId;
    public DateTimeOffset RequestedAt { get; } = requestedAt;
    public string Status { get; set; } = "pendente";
    public RouletteJobResult? Result { get; set; }
    public string? Message { get; set; }
}

/// <summary>
/// Fila das tarefas da roleta: o pedido entra aqui e responde na hora; o serviço em segundo plano processa uma por vez,
/// sem prender a navegação.
/// </summary>
public interface IRouletteJobQueue
{
    RouletteJob Enqueue(string dayId, string kind, string? managerId);
    RouletteJob? Get(string id);
    ValueTask<RouletteJob> DequeueAsync(CancellationToken cancellationToken);
}
