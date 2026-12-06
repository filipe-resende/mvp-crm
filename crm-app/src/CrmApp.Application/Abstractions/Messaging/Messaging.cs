namespace CrmApp.Application.Abstractions.Messaging;

/// <summary>Resultado vazio para comandos que não retornam dados.</summary>
public readonly record struct Unit
{
    public static readonly Unit Value = new();
}

/// <summary>Marcador comum de requisições despachadas pelo <see cref="ISender"/>.</summary>
public interface IRequest<TResponse>;

/// <summary>Comando: altera estado e é persistido via Unit of Work.</summary>
public interface ICommand<TResponse> : IRequest<TResponse>;

/// <summary>Comando sem retorno.</summary>
public interface ICommand : ICommand<Unit>;

/// <summary>Consulta: somente leitura, sem rastreamento de alterações.</summary>
public interface IQuery<TResponse> : IRequest<TResponse>;

public interface ICommandHandler<in TCommand, TResponse> where TCommand : ICommand<TResponse>
{
    Task<TResponse> Handle(TCommand command, CancellationToken cancellationToken);
}

public interface IQueryHandler<in TQuery, TResponse> where TQuery : IQuery<TResponse>
{
    Task<TResponse> Handle(TQuery query, CancellationToken cancellationToken);
}

/// <summary>Despacha comandos e consultas para o handler correspondente.</summary>
public interface ISender
{
    Task<TResponse> Send<TResponse>(IRequest<TResponse> request, CancellationToken cancellationToken = default);
}
