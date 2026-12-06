using System.Collections.Concurrent;
using System.Linq.Expressions;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Domain.Common;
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
internal sealed class UnitOfWork(CrmDbContext context) : IUnitOfWork
{
    private readonly ConcurrentDictionary<Type, object> _repositories = new();

    public IRepository<TEntity> Repository<TEntity>() where TEntity : Entity =>
        (IRepository<TEntity>)_repositories.GetOrAdd(typeof(TEntity), _ => new Repository<TEntity>(context));

    public Task<int> SaveChangesAsync(CancellationToken cancellationToken = default) =>
        context.SaveChangesAsync(cancellationToken);
}

/// <summary>Lado de leitura do CQRS: consultas sem rastreamento de alterações.</summary>
internal sealed class ReadDbContext(CrmDbContext context) : IReadDbContext
{
    public IQueryable<TEntity> Query<TEntity>() where TEntity : Entity => context.Set<TEntity>().AsNoTracking();
}
