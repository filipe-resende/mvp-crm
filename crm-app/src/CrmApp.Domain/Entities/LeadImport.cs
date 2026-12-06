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

    public static LeadImport Request(string source, string? fileName, long? fileSize, string? content,
        string requestedBy, DateTimeOffset requestedAt) =>
        new(NewId(), source, "pendente", fileName, fileSize, content, requestedBy, requestedAt, null);
}
