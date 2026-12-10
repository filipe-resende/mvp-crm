using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.Sales;

public sealed record SaleDto(string Id, string BrokerId, string LeadName, decimal Value, DateTimeOffset ClosedAt);

public sealed record GetSalesQuery(string? BrokerId, DateTimeOffset? From, DateTimeOffset? To) : IQuery<IReadOnlyList<SaleDto>>;

internal sealed class GetSalesQueryHandler(IReadDbContext db, ICurrentAccess currentAccess) : IQueryHandler<GetSalesQuery, IReadOnlyList<SaleDto>>
{
    public async Task<IReadOnlyList<SaleDto>> Handle(GetSalesQuery q, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        var sales = db.Query<Sale>();
        // Corretor: as vendas da equipe dele (Performance do Dia mostra todos).
        if (access.IsBroker)
        {
            var team = db.TeamBrokerIds(access.TeamId);
            sales = sales.Where(s => team.Contains(s.BrokerId));
        }
        if (q.BrokerId is not null) sales = sales.Where(s => s.BrokerId == q.BrokerId);
        if (q.From is { } from) sales = sales.Where(s => s.ClosedAt >= from);
        if (q.To is { } to) sales = sales.Where(s => s.ClosedAt <= to);

        return await sales.OrderByDescending(s => s.ClosedAt)
            .Select(s => new SaleDto(s.Id, s.BrokerId, s.LeadName, s.Value, s.ClosedAt)).ToListAsync(cancellationToken);
    }
}
