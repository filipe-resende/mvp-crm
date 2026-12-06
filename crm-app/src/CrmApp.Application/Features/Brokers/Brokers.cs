using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.Brokers;

public sealed record BrokerDto(string Id, string Name, string ShortName);

public sealed record GetBrokersQuery : IQuery<IReadOnlyList<BrokerDto>>;

public sealed record GetBrokerByIdQuery(string Id) : IQuery<BrokerDto>;

internal sealed class GetBrokersQueryHandler(IReadDbContext db) : IQueryHandler<GetBrokersQuery, IReadOnlyList<BrokerDto>>
{
    public async Task<IReadOnlyList<BrokerDto>> Handle(GetBrokersQuery query, CancellationToken cancellationToken) =>
        await db.Query<Broker>().OrderBy(b => b.Name)
            .Select(b => new BrokerDto(b.Id, b.Name, b.ShortName)).ToListAsync(cancellationToken);
}

internal sealed class GetBrokerByIdQueryHandler(IReadDbContext db) : IQueryHandler<GetBrokerByIdQuery, BrokerDto>
{
    public async Task<BrokerDto> Handle(GetBrokerByIdQuery query, CancellationToken cancellationToken) =>
        await db.Query<Broker>().Where(b => b.Id == query.Id)
            .Select(b => new BrokerDto(b.Id, b.Name, b.ShortName)).FirstOrDefaultAsync(cancellationToken)
        ?? throw new NotFoundException(nameof(Broker), query.Id);
}
