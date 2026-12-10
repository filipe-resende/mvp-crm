using System.Collections.Concurrent;
using System.Linq.Expressions;
using CrmApp.Application.Abstractions.Persistence;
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
internal sealed class UnitOfWork(CrmDbContext context, TimeProvider clock) : IUnitOfWork
{
    private readonly ConcurrentDictionary<Type, object> _repositories = new();

    public IRepository<TEntity> Repository<TEntity>() where TEntity : Entity =>
        (IRepository<TEntity>)_repositories.GetOrAdd(typeof(TEntity), _ => new Repository<TEntity>(context));

    public Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        RecordLeadEvents();
        return context.SaveChangesAsync(cancellationToken);
    }

    /// <summary>
    /// Grava os marcos dos leads alterados (entrada, mudança de etapa, novo corretor) junto com a alteração, venha ela
    /// de onde vier: são a base do Dashboard e dos Relatórios.
    /// </summary>
    private void RecordLeadEvents()
    {
        var now = clock.GetLocalNow();
        var events = new List<LeadEvent>();
        foreach (var entry in context.ChangeTracker.Entries<Lead>())
        {
            var lead = entry.Entity;
            if (entry.State == EntityState.Added)
            {
                events.Add(new LeadEvent(lead.Id, LeadEvent.Entered, null, lead.StageId, lead.BrokerId, lead.CreatedAt));
                if (lead.BrokerId is not null)
                    events.Add(new LeadEvent(lead.Id, LeadEvent.Received, null, lead.StageId, lead.BrokerId,
                        lead.AssignedAt ?? lead.CreatedAt));
                continue;
            }
            if (entry.State != EntityState.Modified) continue;
            var fromStage = (string)entry.Property(nameof(Lead.StageId)).OriginalValue!;
            if (fromStage != lead.StageId)
                events.Add(new LeadEvent(lead.Id, LeadEvent.StageChanged, fromStage, lead.StageId, lead.BrokerId, now));
            var fromBroker = (string?)entry.Property(nameof(Lead.BrokerId)).OriginalValue;
            if (lead.BrokerId is not null && fromBroker != lead.BrokerId)
                events.Add(new LeadEvent(lead.Id, LeadEvent.Received, fromStage, lead.StageId, lead.BrokerId, now));
            var fromOffer = (string?)entry.Property(nameof(Lead.OfferedToBrokerId)).OriginalValue;
            if (lead.OfferedToBrokerId is not null && fromOffer != lead.OfferedToBrokerId)
                events.Add(new LeadEvent(lead.Id, LeadEvent.Offered, fromStage, lead.StageId, lead.OfferedToBrokerId,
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
