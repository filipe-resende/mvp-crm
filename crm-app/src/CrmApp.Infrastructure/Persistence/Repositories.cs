using System.Collections.Concurrent;
using System.Linq.Expressions;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Abstractions.Services;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Infrastructure.Persistence;

internal sealed class Repository<TEntity>(CrmDbContext context) : IRepository<TEntity> where TEntity : Entity
{
    private readonly DbSet<TEntity> _set = context.Set<TEntity>();

    public Task<TEntity?> GetByIdAsync(string id, CancellationToken cancellationToken = default) =>
        _set.FirstOrDefaultAsync(e => e.Id == id, cancellationToken);

    public Task<List<TEntity>> ListAsync(Expression<Func<TEntity, bool>> predicate, CancellationToken cancellationToken = default) =>
        _set.Where(predicate).ToListAsync(cancellationToken);

    public Task<bool> AnyAsync(Expression<Func<TEntity, bool>> predicate, CancellationToken cancellationToken = default) =>
        _set.AnyAsync(predicate, cancellationToken);

    public void Add(TEntity entity) => _set.Add(entity);

    public void Remove(TEntity entity) => _set.Remove(entity);
}

/// <summary>
/// Unit of Work sobre o <see cref="CrmDbContext"/>: os repositórios compartilham o mesmo contexto,
/// e <see cref="SaveChangesAsync"/> grava tudo em uma transação.
/// </summary>
internal sealed class UnitOfWork(CrmDbContext context, TimeProvider clock, ICurrentUser? currentUser = null) : IUnitOfWork
{
    private readonly ConcurrentDictionary<Type, object> _repositories = new();

    public IRepository<TEntity> Repository<TEntity>() where TEntity : Entity =>
        (IRepository<TEntity>)_repositories.GetOrAdd(typeof(TEntity), _ => new Repository<TEntity>(context));

    public async Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        await RecordLeadEventsAsync(cancellationToken);
        return await context.SaveChangesAsync(cancellationToken);
    }

    /// <summary>
    /// Conta do usuário da requisição, autor dos eventos. Sem requisição (roleta, prazos, sincronização em segundo
    /// plano) não há usuário: o evento fica como do sistema.
    /// </summary>
    private async Task<(string? Id, string? Name)> ActorAsync(CancellationToken cancellationToken)
    {
        if (currentUser?.Id is not { } userId) return (null, null);
        var account = await context.Set<Account>().AsNoTracking()
            .Where(a => a.UserId == userId).Select(a => new { a.Id, a.Name })
            .FirstOrDefaultAsync(cancellationToken);
        return (account?.Id, account?.Name);
    }

    /// <summary>
    /// Grava os marcos dos leads alterados (entrada, mudança de etapa, novo corretor, oferta encerrada, saída do
    /// corretor) junto com a alteração, venha ela de onde vier: são a base do Dashboard, dos Relatórios e do histórico de
    /// passagem pelos corretores. As saídas vêm antes das entradas do mesmo salvamento.
    /// </summary>
    private async Task RecordLeadEventsAsync(CancellationToken cancellationToken)
    {
        var entries = context.ChangeTracker.Entries<Lead>()
            .Where(e => e.State is EntityState.Added or EntityState.Modified).ToList();
        if (entries.Count == 0) return;
        var now = clock.GetLocalNow();
        var (actorId, actorName) = await ActorAsync(cancellationToken);
        var events = new List<LeadEvent>();
        LeadEvent Event(string leadId, string kind, string? fromStage, string toStage, string? brokerId,
            DateTimeOffset at) => new(leadId, kind, fromStage, toStage, brokerId, at, actorId, actorName);
        foreach (var entry in entries)
        {
            var lead = entry.Entity;
            if (entry.State == EntityState.Added)
            {
                events.Add(Event(lead.Id, LeadEvent.Entered, null, lead.StageId, lead.BrokerId, lead.CreatedAt));
                if (lead.BrokerId is not null)
                    events.Add(Event(lead.Id, LeadEvent.Received, null, lead.StageId, lead.BrokerId,
                        lead.AssignedAt ?? lead.CreatedAt));
                continue;
            }
            if (entry.State != EntityState.Modified) continue;
            var fromStage = (string)entry.Property(nameof(Lead.StageId)).OriginalValue!;
            var fromBroker = (string?)entry.Property(nameof(Lead.BrokerId)).OriginalValue;
            var fromOffer = (string?)entry.Property(nameof(Lead.OfferedToBrokerId)).OriginalValue;
            // Oferta que acabou sem o corretor ficar com o lead (recusou, venceu ou outro puxou da fila).
            if (fromOffer is not null && lead.OfferedToBrokerId != fromOffer && lead.BrokerId != fromOffer)
                events.Add(Event(lead.Id, LeadEvent.OfferEnded, fromStage, lead.StageId, fromOffer, now));
            if (fromBroker is not null && lead.BrokerId != fromBroker)
                events.Add(Event(lead.Id, LeadEvent.Left, fromStage, lead.StageId, fromBroker, now));
            if (fromStage != lead.StageId)
                events.Add(Event(lead.Id, LeadEvent.StageChanged, fromStage, lead.StageId, lead.BrokerId, now));
            if (lead.BrokerId is not null && fromBroker != lead.BrokerId)
                events.Add(Event(lead.Id, LeadEvent.Received, fromStage, lead.StageId, lead.BrokerId, now));
            if (lead.OfferedToBrokerId is not null && fromOffer != lead.OfferedToBrokerId)
                events.Add(Event(lead.Id, LeadEvent.Offered, fromStage, lead.StageId, lead.OfferedToBrokerId,
                    lead.OfferedAt ?? now));
        }
        if (events.Count > 0) context.Set<LeadEvent>().AddRange(events);
    }
}

/// <summary>Lado de leitura do CQRS: consultas sem rastreamento de alterações.</summary>
internal sealed class ReadDbContext(CrmDbContext context) : IReadDbContext
{
    public IQueryable<TEntity> Query<TEntity>() where TEntity : Entity => context.Set<TEntity>().AsNoTracking();
}
