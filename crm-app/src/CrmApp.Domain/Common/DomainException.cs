namespace CrmApp.Domain.Common;

/// <summary>Violação de regra de negócio do domínio.</summary>
public sealed class DomainException(string message) : Exception(message);
