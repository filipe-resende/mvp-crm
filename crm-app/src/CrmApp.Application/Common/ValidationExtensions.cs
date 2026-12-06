using FluentValidation;

namespace CrmApp.Application.Common;

internal static class ValidationExtensions
{
    public static IRuleBuilderOptions<T, string> In<T>(this IRuleBuilder<T, string> rule, IReadOnlyCollection<string> allowed) =>
        rule.Must(allowed.Contains).WithMessage($"Valor inválido. Permitidos: {string.Join(", ", allowed)}.");

    public static IRuleBuilderOptions<T, string?> InOrNull<T>(this IRuleBuilder<T, string?> rule, IReadOnlyCollection<string> allowed) =>
        rule.Must(v => v is null || allowed.Contains(v)).WithMessage($"Valor inválido. Permitidos: {string.Join(", ", allowed)}.");

    /// <summary>Aplica regras ao valor de um <see cref="Optional{T}"/> somente quando o campo foi enviado.</summary>
    public static void WhenSent<T, TProperty>(this AbstractValidator<T> validator,
        System.Linq.Expressions.Expression<Func<T, Optional<TProperty>>> field,
        Action<IRuleBuilderInitial<T, TProperty>> rules)
    {
        var getter = field.Compile();
        var name = ((System.Linq.Expressions.MemberExpression)field.Body).Member.Name;
        validator.When(x => getter(x).HasValue, () =>
            rules(validator.RuleFor(x => getter(x).Value)
                .Configure(rule => rule.PropertyName = char.ToLowerInvariant(name[0]) + name[1..])));
    }
}

