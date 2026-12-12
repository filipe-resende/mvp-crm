using CrmApp.Domain.Entities;

namespace CrmApp.Application.Features.Leads;

public sealed record LeadDto(
    string Id, string StageId, string Name, string Temperature, string Awareness, string? TypologyId,
    string PrimaryPhone, string? SecondaryPhone, string? IncomeRangeId, string OriginId, string? SourcePageId,
    string? ReferredBy, string? BrokerId, DateTimeOffset CreatedAt, string? Email, string? Region, string? Purpose,
    string? BudgetRange, string? DownPayment, string? Timeframe, string? PaymentMethod, string? Notes,
    DateTimeOffset? AssignedAt, DateTimeOffset? ReturnedToPoolAt, string? ExternalId, string? ManagerId,
    string? ForwardedByBrokerId, string? OfferedToBrokerId, DateTimeOffset? OfferedAt, string? SourceSheetId = null);

internal static class LeadMapping
{
    public static LeadDto ToDto(this Lead l) => new(
        l.Id, l.StageId, l.Name, l.Temperature, l.Awareness, l.TypologyId, l.PrimaryPhone, l.SecondaryPhone,
        l.IncomeRangeId, l.OriginId, l.SourcePageId, l.ReferredBy, l.BrokerId, l.CreatedAt, l.Email, l.Region,
        l.Purpose, l.BudgetRange, l.DownPayment, l.Timeframe, l.PaymentMethod, l.Notes, l.AssignedAt,
        l.ReturnedToPoolAt, l.ExternalId, l.ManagerId, l.ForwardedByBrokerId, l.OfferedToBrokerId, l.OfferedAt, l.SourceSheetId);
}
