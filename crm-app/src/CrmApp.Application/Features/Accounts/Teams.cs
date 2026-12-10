using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Common;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.Accounts;

/// <summary>Equipe: o id e o nome do gerente dono dela.</summary>
public sealed record TeamDto(string Id, string Name);

/// <summary>
/// Equipes ativas para o filtro "Equipe" do Dashboard e dos Relatórios, que é aberto a qualquer conta ativa (todo mundo
/// vê os números de todas as equipes).
/// </summary>
public sealed record GetTeamsQuery : IQuery<IReadOnlyList<TeamDto>>;

internal sealed class GetTeamsQueryHandler(IReadDbContext db, ICurrentAccess currentAccess)
    : IQueryHandler<GetTeamsQuery, IReadOnlyList<TeamDto>>
{
    public async Task<IReadOnlyList<TeamDto>> Handle(GetTeamsQuery query, CancellationToken cancellationToken)
    {
        await currentAccess.GetAsync(cancellationToken);
        return await db.Query<Account>()
            .Where(a => a.Role == Catalogs.ManagerRole && a.Status == "ativo")
            .OrderBy(a => a.Name)
            .Select(a => new TeamDto(a.Id, a.Name))
            .ToListAsync(cancellationToken);
    }
}
