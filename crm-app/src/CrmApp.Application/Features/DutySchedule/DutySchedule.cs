using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.DutySchedule;

public sealed record DutyShiftDto(string Id, DateOnly Date, IReadOnlyList<string> BrokerIds);

public sealed record GetDutyScheduleQuery(DateOnly? From, DateOnly? To) : IQuery<IReadOnlyList<DutyShiftDto>>;

internal sealed class GetDutyScheduleQueryHandler(IReadDbContext db)
    : IQueryHandler<GetDutyScheduleQuery, IReadOnlyList<DutyShiftDto>>
{
    public async Task<IReadOnlyList<DutyShiftDto>> Handle(GetDutyScheduleQuery q, CancellationToken cancellationToken)
    {
        var shifts = db.Query<DutyShift>();
        if (q.From is { } from) shifts = shifts.Where(s => s.Date >= from);
        if (q.To is { } to) shifts = shifts.Where(s => s.Date <= to);

        var rows = await shifts.OrderBy(s => s.Date).ToListAsync(cancellationToken);
        return rows.Select(s => new DutyShiftDto(s.Id, s.Date, s.BrokerIds)).ToList();
    }
}
