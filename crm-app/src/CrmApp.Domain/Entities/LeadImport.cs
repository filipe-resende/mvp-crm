using CrmApp.Domain.Common;

namespace CrmApp.Domain.Entities;

/// <summary>Resumo do processamento de uma importação.</summary>
public sealed record LeadImportSummary(int Created, int Duplicated, int Invalid);

/// <summary>Solicitação de importação de leads (planilha, texto do WhatsApp ou Meta Ads).</summary>
public sealed class LeadImport : Entity
{
    public string Source { get; private set; } = string.Empty;
    public string Status { get; private set; } = string.Empty;
    public string? FileName { get; private set; }
    public long? FileSize { get; private set; }
    public string? Content { get; private set; }
    public string RequestedBy { get; private set; } = string.Empty;
    public DateTimeOffset RequestedAt { get; private set; }
    public LeadImportSummary? Summary { get; private set; }
    /// <summary>Equipe que pediu (id da conta do gerente); a sincronização do Meta Ads conclui o pedido da equipe.</summary>
    public string? ManagerId { get; private set; }
    /// <summary>
    /// Corretor que pediu (só quando o pedido vem de um corretor): os leads do texto importado ficam com ele, em vez de
    /// irem para a fila da equipe.
    /// </summary>
    public string? BrokerId { get; private set; }

    private LeadImport() { }

    public LeadImport(string id, string source, string status, string? fileName, long? fileSize, string? content,
        string requestedBy, DateTimeOffset requestedAt, LeadImportSummary? summary) : base(id)
    {
        Source = Guard.OneOf(source, Catalogs.LeadImportSources, nameof(Source));
        Status = Guard.OneOf(status, Catalogs.LeadImportStatuses, nameof(Status));
        FileName = fileName;
        FileSize = fileSize;
        Content = content;
        RequestedBy = Guard.Required(requestedBy, nameof(RequestedBy));
        RequestedAt = requestedAt;
        Summary = summary;
    }

    /// <summary>Processamento concluído com o resumo (criados, duplicados, inválidos).</summary>
    public void Complete(LeadImportSummary summary)
    {
        Status = "concluido";
        Summary = summary;
    }

    /// <summary>Observação do processamento (ex.: abas ignoradas da planilha), mostrada no histórico.</summary>
    public void Annotate(string note) => Content = note.Length <= 2000 ? note : note[..2000];

    /// <summary>Processamento falhou (ex.: planilha sem acesso).</summary>
    public void Fail() => Status = "erro";

    public static LeadImport Request(string source, string? fileName, long? fileSize, string? content,
        string requestedBy, DateTimeOffset requestedAt, string? managerId = null, string? brokerId = null) =>
        new(NewId(), source, "pendente", fileName, fileSize, content, requestedBy, requestedAt, null)
        {
            ManagerId = managerId,
            BrokerId = brokerId,
        };
}
