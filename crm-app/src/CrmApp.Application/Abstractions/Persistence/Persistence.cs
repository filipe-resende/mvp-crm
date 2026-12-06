using System.Linq.Expressions;
using CrmApp.Domain.Common;

namespace CrmApp.Application.Abstractions.Persistence;

/// <summary>Repositório do lado de escrita (entidades rastreadas).</summary>
public interface IRepository<TEntity> where TEntity : Entity
{
    Task<TEntity?> GetByIdAsync(string id, CancellationToken cancellationToken = default);
    Task<List<TEntity>> ListAsync(Expression<Func<TEntity, bool>> predicate, CancellationToken cancellationToken = default);
    Task<bool> AnyAsync(Expression<Func<TEntity, bool>> predicate, CancellationToken cancellationToken = default);
    void Add(TEntity entity);
    void Remove(TEntity entity);
}

/// <summary>
/// Unit of Work: agrupa as alterações dos repositórios e as grava em uma única transação.
/// </summary>
public interface IUnitOfWork
{
    IRepository<TEntity> Repository<TEntity>() where TEntity : Entity;
    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}

/// <summary>Acesso do lado de leitura (CQRS): consultas sem rastreamento.</summary>
public interface IReadDbContext
{
    IQueryable<TEntity> Query<TEntity>() where TEntity : Entity;
}
