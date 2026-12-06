using System.Collections.Concurrent;
using FluentValidation;
using Microsoft.Extensions.DependencyInjection;

namespace CrmApp.Application.Abstractions.Messaging;

/// <summary>
/// Dispatcher CQRS: valida a requisição (FluentValidation) e chama o handler registrado no DI.
/// </summary>
internal sealed class Sender(IServiceProvider serviceProvider) : ISender
{
    private static readonly ConcurrentDictionary<Type, object> Wrappers = new();

    public Task<TResponse> Send<TResponse>(IRequest<TResponse> request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var wrapper = (RequestHandlerWrapper<TResponse>)Wrappers.GetOrAdd(request.GetType(), static requestType =>
        {
            var responseType = typeof(TResponse);
            var wrapperType = requestType.GetInterfaces().Any(i => i.IsGenericType && i.GetGenericTypeDefinition() == typeof(ICommand<>))
                ? typeof(CommandHandlerWrapper<,>).MakeGenericType(requestType, responseType)
                : typeof(QueryHandlerWrapper<,>).MakeGenericType(requestType, responseType);
            return Activator.CreateInstance(wrapperType)!;
        });
        return wrapper.Handle(request, serviceProvider, cancellationToken);
    }

    private abstract class RequestHandlerWrapper<TResponse>
    {
        public abstract Task<TResponse> Handle(object request, IServiceProvider services, CancellationToken cancellationToken);

        protected static async Task ValidateAsync<TRequest>(TRequest request, IServiceProvider services, CancellationToken cancellationToken)
        {
            var validators = services.GetServices<IValidator<TRequest>>().ToArray();
            if (validators.Length == 0) return;

            var context = new ValidationContext<TRequest>(request);
            var results = await Task.WhenAll(validators.Select(v => v.ValidateAsync(context, cancellationToken)));
            var failures = results.SelectMany(r => r.Errors).Where(f => f is not null).ToList();
            if (failures.Count > 0) throw new ValidationException(failures);
        }
    }

    private sealed class CommandHandlerWrapper<TCommand, TResponse> : RequestHandlerWrapper<TResponse>
        where TCommand : ICommand<TResponse>
    {
        public override async Task<TResponse> Handle(object request, IServiceProvider services, CancellationToken cancellationToken)
        {
            var command = (TCommand)request;
            await ValidateAsync(command, services, cancellationToken);
            return await services.GetRequiredService<ICommandHandler<TCommand, TResponse>>().Handle(command, cancellationToken);
        }
    }

    private sealed class QueryHandlerWrapper<TQuery, TResponse> : RequestHandlerWrapper<TResponse>
        where TQuery : IQuery<TResponse>
    {
        public override async Task<TResponse> Handle(object request, IServiceProvider services, CancellationToken cancellationToken)
        {
            var query = (TQuery)request;
            await ValidateAsync(query, services, cancellationToken);
            return await services.GetRequiredService<IQueryHandler<TQuery, TResponse>>().Handle(query, cancellationToken);
        }
    }
}
