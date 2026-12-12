using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Abstractions.Services;
using CrmApp.Application.Common;
using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.MetaAds;

// ---------- Verificação do Drive (serviço de automação, a cada ciclo) ----------

/// <summary>
/// Procura no Google Drive as planilhas compartilhadas com a service account e liga cada uma à equipe certa, sem colar
/// link. Liga sozinha quando quem compartilhou é um gerente ativo (mesmo e-mail do login) e a equipe dele ainda não tem
/// planilha; nos outros casos a planilha espera alguém escolher a equipe na tela. Devolve quantas ligou sozinha.
/// </summary>
public sealed record DiscoverSharedSheetsCommand : ICommand<DiscoverSharedSheetsOutcome>;

/// <summary>Resultado da verificação: planilhas ligadas sozinhas, novas pendentes e o problema (Drive API desligada...).</summary>
public sealed record DiscoverSharedSheetsOutcome(int Linked, int Pending, string? Message);

internal sealed class DiscoverSharedSheetsCommandHandler(
    IUnitOfWork unitOfWork,
    IReadDbContext db,
    IGoogleSheetsReader sheets,
    TimeProvider clock) : ICommandHandler<DiscoverSharedSheetsCommand, DiscoverSharedSheetsOutcome>
{
    public async Task<DiscoverSharedSheetsOutcome> Handle(DiscoverSharedSheetsCommand command, CancellationToken cancellationToken)
    {
        if (sheets.CredentialEmail is null) return new DiscoverSharedSheetsOutcome(0, 0, null);

        var settings = await unitOfWork.GetRequiredAsync<MetaAdsSettings>(MetaAdsSettings.SingletonId, cancellationToken);
        var now = clock.GetUtcNow();

        IReadOnlyList<SharedSpreadsheet> files;
        try
        {
            files = await sheets.ListSharedSpreadsheetsAsync(cancellationToken);
        }
        catch (GoogleSheetsException ex)
        {
            var message = ReceivedSheetMessages.ForDriveError(ex);
            settings.RecordDriveCheck(now, message);
            await unitOfWork.SaveChangesAsync(cancellationToken);
            return new DiscoverSharedSheetsOutcome(0, 0, message);
        }
        settings.RecordDriveCheck(now, null);

        var known = (await unitOfWork.Repository<ReceivedSheet>().ListAsync(_ => true, cancellationToken))
            .ToDictionary(s => s.Id, StringComparer.Ordinal);
        var teamSheets = (await unitOfWork.Repository<TeamSheet>().ListAsync(_ => true, cancellationToken))
            .ToDictionary(s => s.Id, StringComparer.Ordinal);
        var teamOfSheet = teamSheets.Values.Where(t => t.SheetId is not null)
            .GroupBy(t => t.SheetId!, StringComparer.Ordinal).ToDictionary(g => g.Key, g => g.First().Id, StringComparer.Ordinal);
        var managers = (await db.Query<Account>()
                .Where(a => a.Role == Catalogs.ManagerRole && a.Status == "ativo" && a.Email != null)
                .Select(a => new { a.Id, a.Name, a.Email })
                .ToListAsync(cancellationToken))
            .GroupBy(a => a.Email!, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

        int linked = 0, pending = 0;
        foreach (var file in files)
        {
            if (known.TryGetValue(file.Id, out var received))
            {
                if (!received.IsPending) continue;
                received.Rename(file.Title);
                // Alguém colou o link dessa planilha numa equipe: ela deixa de esperar.
                if (teamOfSheet.TryGetValue(file.Id, out var team))
                    received.Link(team, automatic: false, ReceivedSheetMessages.AlreadyConfigured, now);
                continue;
            }

            received = new ReceivedSheet(file.Id, file.Title, file.SharedByEmail, file.SharedByName, now);
            unitOfWork.Repository<ReceivedSheet>().Add(received);

            if (teamOfSheet.TryGetValue(file.Id, out var configuredTeam))
            {
                received.Link(configuredTeam, automatic: false, ReceivedSheetMessages.AlreadyConfigured, now);
                continue;
            }

            var manager = received.SharedByEmail is { } email ? managers.GetValueOrDefault(email) : null;
            if (manager is null)
            {
                received.Hold(null, received.SharedByEmail is null
                    ? "O Google não informou quem compartilhou: escolha a equipe."
                    : $"{received.SharedByEmail} não é o e-mail de login de um gerente no CRM: escolha a equipe.");
                pending++;
                continue;
            }

            teamSheets.TryGetValue(manager.Id, out var sheet);
            if (sheet?.SheetId is not null)
            {
                // Não troca a planilha de uma equipe sem ninguém pedir.
                received.Hold(manager.Id, $"A equipe de {manager.Name} já tem outra planilha: use esta para trocar.");
                pending++;
                continue;
            }

            if (sheet is null)
            {
                sheet = new TeamSheet(manager.Id);
                unitOfWork.Repository<TeamSheet>().Add(sheet);
                teamSheets[manager.Id] = sheet;
            }
            sheet.UseSheet(file.Id);
            teamOfSheet[file.Id] = manager.Id;
            received.Link(manager.Id, automatic: true,
                $"Ligada sozinha: compartilhada pelo gerente {manager.Name}.", now);
            linked++;
        }

        // Pendentes que deixaram de ser compartilhadas (o gerente tirou o acesso): somem da lista. A lista vem paginada
        // até 1.000 planilhas; acima disso não remove, para não apagar o que só não coube.
        if (files.Count < 1000)
        {
            var visible = files.Select(f => f.Id).ToHashSet(StringComparer.Ordinal);
            foreach (var gone in known.Values.Where(s => s.IsPending && !visible.Contains(s.Id)))
                unitOfWork.Repository<ReceivedSheet>().Remove(gone);
        }

        await unitOfWork.SaveChangesAsync(cancellationToken);
        return new DiscoverSharedSheetsOutcome(linked, pending, null);
    }
}

internal static class ReceivedSheetMessages
{
    public const string AlreadyConfigured = "Já era a planilha configurada da equipe.";

    public static string ForDriveError(GoogleSheetsException ex) => ex.StatusCode switch
    {
        401 => "O Google recusou a chave da service account. Gere uma nova chave e instale no servidor.",
        403 => "O Google recusou a busca de planilhas compartilhadas (403): ative a Google Drive API no projeto do " +
               "Google Cloud da service account (APIs e serviços → Biblioteca → Google Drive API → Ativar).",
        429 => "O Google limitou as consultas ao Drive (cota). A próxima tentativa é automática.",
        _ => $"Não foi possível buscar as planilhas compartilhadas: {ex.Message}",
    };
}

// ---------- Tela: planilhas recebidas ----------

public sealed record ReceivedSheetDto(string Id, string Title, string? SharedByEmail, string? SharedByName,
    DateTimeOffset ReceivedAt, string Status, string? ManagerId, string? TeamName, string? Note, bool Automatic,
    DateTimeOffset? ResolvedAt);

/// <summary>
/// Planilhas recebidas pelo Drive: as que esperam a equipe (<c>Pending</c>) e as ligadas nos últimos 7 dias
/// (<c>RecentlyLinked</c>), mais o estado da verificação (<c>CheckMessage</c> = problema, ex.: Drive API desligada).
/// </summary>
public sealed record ReceivedSheetsDto(IReadOnlyList<ReceivedSheetDto> Pending, IReadOnlyList<ReceivedSheetDto> RecentlyLinked,
    DateTimeOffset? CheckedAt, string? CheckMessage, string? ServiceAccountEmail);

/// <summary>
/// Gerente: vê as pendentes sem equipe sugerida ou sugeridas para a equipe dele, e as ligadas à equipe dele. Quem vê
/// todas as equipes vê todas. Corretor: 403.
/// </summary>
public sealed record GetReceivedSheetsQuery : IQuery<ReceivedSheetsDto>;

internal sealed class GetReceivedSheetsQueryHandler(IReadDbContext db, ICurrentAccess currentAccess, IGoogleSheetsReader sheets,
    TimeProvider clock) : IQueryHandler<GetReceivedSheetsQuery, ReceivedSheetsDto>
{
    public async Task<ReceivedSheetsDto> Handle(GetReceivedSheetsQuery query, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        access.EnsureManagement();

        var since = clock.GetUtcNow().AddDays(-7);
        var list = await ReceivedSheetAccess.Visible(db.Query<ReceivedSheet>(), access)
            .Where(s => s.Status == ReceivedSheet.Pending || (s.Status == ReceivedSheet.Linked && s.ResolvedAt >= since))
            .ToListAsync(cancellationToken);
        var teamIds = list.Where(s => s.ManagerId != null).Select(s => s.ManagerId!).Distinct().ToList();
        var names = await db.Query<Account>().Where(a => teamIds.Contains(a.Id))
            .ToDictionaryAsync(a => a.Id, a => a.Name, cancellationToken);
        var settings = await db.Query<MetaAdsSettings>().FirstOrDefaultAsync(cancellationToken);

        ReceivedSheetDto ToDto(ReceivedSheet s) => ReceivedSheetAccess.ToDto(s, s.ManagerId is { } m ? names.GetValueOrDefault(m) : null);
        return new ReceivedSheetsDto(
            list.Where(s => s.IsPending).OrderByDescending(s => s.ReceivedAt).Select(ToDto).ToList(),
            list.Where(s => !s.IsPending).OrderByDescending(s => s.ResolvedAt).Select(ToDto).ToList(),
            settings?.DriveCheckedAt, settings?.DriveCheckMessage, sheets.CredentialEmail);
    }
}

/// <summary>
/// Usa a planilha recebida na equipe: gerente na própria (sem <c>ManagerId</c>), quem vê todas escolhe com
/// <c>ManagerId</c>. Se a equipe já tinha planilha, esta passa a ser a planilha dela (as abas ignoradas ficam). Acorda a
/// sincronização para importar na hora.
/// </summary>
public sealed record LinkReceivedSheetCommand(string Id, string? ManagerId = null) : ICommand<ReceivedSheetDto>;

internal sealed class LinkReceivedSheetCommandHandler(IUnitOfWork unitOfWork, ICurrentAccess currentAccess,
    IMetaAdsSyncSignal signal, TimeProvider clock) : ICommandHandler<LinkReceivedSheetCommand, ReceivedSheetDto>
{
    public async Task<ReceivedSheetDto> Handle(LinkReceivedSheetCommand command, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        access.EnsureManagement();
        var received = await ReceivedSheetAccess.GetPendingAsync(unitOfWork, access, command.Id, cancellationToken);
        var team = access.RequireTeam(command.ManagerId);

        var account = await unitOfWork.Repository<Account>().GetByIdAsync(team, cancellationToken);
        if (account is null || account.Role != Catalogs.ManagerRole)
            throw new DomainException("Escolha a equipe de um gerente.");
        if (await unitOfWork.Repository<TeamSheet>().AnyAsync(t => t.SheetId == received.Id && t.Id != team, cancellationToken))
            throw new ConflictException("Esta planilha já é usada por outra equipe.");

        var sheet = await unitOfWork.Repository<TeamSheet>().GetByIdAsync(team, cancellationToken);
        if (sheet is null)
        {
            sheet = new TeamSheet(team);
            unitOfWork.Repository<TeamSheet>().Add(sheet);
        }
        sheet.UseSheet(received.Id);
        received.Link(team, automatic: false, $"Ligada à equipe de {account.Name} na tela.", clock.GetUtcNow());

        await unitOfWork.SaveChangesAsync(cancellationToken);
        signal.Request();
        return ReceivedSheetAccess.ToDto(received, account.Name);
    }
}

/// <summary>Descarta a planilha recebida (não é de leads): sai da lista e não volta enquanto continuar compartilhada.</summary>
public sealed record DiscardReceivedSheetCommand(string Id) : ICommand<ReceivedSheetDto>;

internal sealed class DiscardReceivedSheetCommandHandler(IUnitOfWork unitOfWork, ICurrentAccess currentAccess, TimeProvider clock)
    : ICommandHandler<DiscardReceivedSheetCommand, ReceivedSheetDto>
{
    public async Task<ReceivedSheetDto> Handle(DiscardReceivedSheetCommand command, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        access.EnsureManagement();
        var received = await ReceivedSheetAccess.GetPendingAsync(unitOfWork, access, command.Id, cancellationToken);
        received.Discard(clock.GetUtcNow());
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return ReceivedSheetAccess.ToDto(received, null);
    }
}

internal static class ReceivedSheetAccess
{
    /// <summary>O que o usuário vê: tudo (quem vê todas) ou o sem equipe sugerida e o da própria equipe (gerente).</summary>
    public static IQueryable<ReceivedSheet> Visible(IQueryable<ReceivedSheet> sheets, AccessContext access) =>
        access.SeesAllTeams ? sheets : sheets.Where(s => s.ManagerId == null || s.ManagerId == access.TeamId);

    public static async Task<ReceivedSheet> GetPendingAsync(IUnitOfWork unitOfWork, AccessContext access, string id,
        CancellationToken cancellationToken)
    {
        var received = await unitOfWork.Repository<ReceivedSheet>().GetByIdAsync(id, cancellationToken);
        if (received is null || !(access.SeesAllTeams || received.ManagerId is null || received.ManagerId == access.TeamId))
            throw new NotFoundException("Planilha recebida", id);
        if (!received.IsPending) throw new DomainException("Esta planilha já foi resolvida: atualize a tela.");
        return received;
    }

    public static ReceivedSheetDto ToDto(ReceivedSheet s, string? teamName) => new(s.Id, s.Title, s.SharedByEmail,
        s.SharedByName, s.ReceivedAt, s.Status, s.ManagerId, teamName, s.Note, s.Automatic, s.ResolvedAt);
}
