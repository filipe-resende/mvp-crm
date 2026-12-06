using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Domain.Common;
using FluentValidation;
using FluentValidation.Results;

namespace CrmApp.Application.Common;

internal static class UnitOfWorkExtensions
{
    /// <summary>Carrega a entidade ou lança <see cref="NotFoundException"/> (404).</summary>
    public static async Task<TEntity> GetRequiredAsync<TEntity>(this IUnitOfWork unitOfWork, string id,
        CancellationToken cancellationToken) where TEntity : Entity =>
        await unitOfWork.Repository<TEntity>().GetByIdAsync(id, cancellationToken)
        ?? throw new NotFoundException(typeof(TEntity).Name, id);

    /// <summary>Valida uma referência opcional (chave estrangeira) antes de gravar; falha com 400.</summary>
    public static async Task EnsureReferenceAsync<TEntity>(this IUnitOfWork unitOfWork, string? id, string field,
        CancellationToken cancellationToken) where TEntity : Entity
    {
        if (id is null) return;
        if (!await unitOfWork.Repository<TEntity>().AnyAsync(e => e.Id == id, cancellationToken))
            throw new ValidationException([new ValidationFailure(field, $"{typeof(TEntity).Name} '{id}' não existe.")]);
    }
}
