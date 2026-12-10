using CrmApp.Domain.Entities;

namespace CrmApp.UnitTests;

/// <summary>Dados prontos para os testes (horário de Brasília, como no sistema).</summary>
internal static class TestData
{
    public static readonly TimeSpan Brasilia = TimeSpan.FromHours(-3);

    public static DateTimeOffset At(int day, int hour = 10, int minute = 0) =>
        new(2026, 12, day, hour, minute, 0, Brasilia);

    public static LeadData LeadData(string stageId = "encaminhar", string? brokerId = null) =>
        new(StageId: stageId, Name: "Maria Souza", Temperature: "quente", Awareness: "NC1", TypologyId: null,
            PrimaryPhone: "(31) 99999-0000", SecondaryPhone: null, IncomeRangeId: null, OriginId: "meta-ads",
            SourcePageId: null, ReferredBy: null, BrokerId: brokerId, Email: null, Region: null, Purpose: null,
            BudgetRange: null, DownPayment: null, Timeframe: null, PaymentMethod: null, Notes: null);

    public static Lead NewLead(string id = "lead-1", string stageId = "encaminhar", string? brokerId = null,
        DateTimeOffset? createdAt = null) =>
        new(id, LeadData(stageId, brokerId), createdAt ?? At(1));

    public static AppointmentData Visit(string leadId, string? brokerId, DateTimeOffset at, int minutes = 60) =>
        new("Visita", "visita", "stand-castelo", leadId, brokerId, at, minutes, null, [60, 0]);
}
