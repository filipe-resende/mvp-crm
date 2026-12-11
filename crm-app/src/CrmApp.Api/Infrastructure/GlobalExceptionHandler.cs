using CrmApp.Application.Common;
using CrmApp.Domain.Common;
using FluentValidation;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace CrmApp.Api.Infrastructure;

/// <summary>Converte exceções da aplicação em respostas ProblemDetails (RFC 9457).</summary>
internal sealed class GlobalExceptionHandler(IProblemDetailsService problemDetails, ILogger<GlobalExceptionHandler> logger)
    : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
    {
        ProblemDetails problem = exception switch
        {
            ValidationException v => new ValidationProblemDetails(v.Errors
                .GroupBy(e => e.PropertyName, StringComparer.OrdinalIgnoreCase)
                .ToDictionary(g => ToCamelCase(g.Key), g => g.Select(e => e.ErrorMessage).Distinct().ToArray()))
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Um ou mais campos são inválidos.",
            },
            DomainException d => Problem(StatusCodes.Status400BadRequest, "Regra de negócio violada.", d.Message),
            NotFoundException n => Problem(StatusCodes.Status404NotFound, "Recurso não encontrado.", n.Message),
            ConflictException c => Problem(StatusCodes.Status409Conflict, "Conflito.", c.Message),
            ForbiddenException f => Problem(StatusCodes.Status403Forbidden, "Acesso negado.", f.Message),
            UnauthorizedException u => Problem(StatusCodes.Status401Unauthorized, "Não autorizado.", u.Message),
            TooManyRequestsException t => Problem(StatusCodes.Status429TooManyRequests, "Muitas tentativas.", t.Message),
            BadHttpRequestException b => Problem(StatusCodes.Status400BadRequest, "Requisição inválida.", b.Message),
            _ => Problem(StatusCodes.Status500InternalServerError, "Erro interno.", "Ocorreu um erro inesperado."),
        };

        if (problem.Status == StatusCodes.Status500InternalServerError)
            logger.LogError(exception, "Erro não tratado em {Method} {Path}", httpContext.Request.Method, httpContext.Request.Path);

        httpContext.Response.StatusCode = problem.Status!.Value;
        if (exception is TooManyRequestsException tooMany)
            httpContext.Response.Headers.RetryAfter = ((int)Math.Ceiling(tooMany.RetryAfter.TotalSeconds)).ToString();
        return await problemDetails.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            ProblemDetails = problem,
            Exception = exception,
        });
    }

    private static ProblemDetails Problem(int status, string title, string detail) =>
        new() { Status = status, Title = title, Detail = detail };

    private static string ToCamelCase(string name) =>
        string.IsNullOrEmpty(name) ? name : char.ToLowerInvariant(name[0]) + name[1..];
}
