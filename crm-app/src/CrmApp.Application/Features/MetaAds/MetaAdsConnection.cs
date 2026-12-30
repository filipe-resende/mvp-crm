using System.Globalization;
using System.Text;
using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Abstractions.Services;
using CrmApp.Application.Common;
using CrmApp.Application.Features.LeadImports;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.MetaAds;

/// <summary>
/// Resultado de uma aba no teste: o cabeçalho lido (vazio se a aba não tem), as colunas esperadas ausentes e se ela será
/// importada (é de leads, com ou sem cabeçalho). <c>Found</c> fica sempre true (as abas vêm da própria planilha); mantido no
/// contrato.
/// </summary>
public sealed record SheetTabCheckDto(string Name, bool Found, IReadOnlyList<string> Headers, IReadOnlyList<string> MissingColumns,
    bool Imported);

/// <summary>
/// Resultado do "Testar Conexão". <c>Success</c> = a planilha abriu com a chave do servidor e pelo menos uma aba tem
/// leads (a mesma leitura da sincronização, <see cref="SpreadsheetLeadRows"/>). O nome das abas não importa; as inativas na configuração não entram. Colunas opcionais ausentes
/// aparecem em <c>MissingColumns</c> sem reprovar o teste.
/// </summary>
public sealed record MetaAdsConnectionTestDto(bool Success, string Message, string? SpreadsheetTitle,
    IReadOnlyList<SheetTabCheckDto> Tabs);

/// <summary>Abre a planilha da equipe com a service account do sistema e confere as abas e o cabeçalho.</summary>
public sealed record TestMetaAdsConnectionCommand(string? ManagerId = null) : ICommand<MetaAdsConnectionTestDto>;

internal sealed class TestMetaAdsConnectionCommandHandler(IReadDbContext db, IGoogleSheetsReader sheets, ICurrentAccess currentAccess)
    : ICommandHandler<TestMetaAdsConnectionCommand, MetaAdsConnectionTestDto>
{
    public async Task<MetaAdsConnectionTestDto> Handle(TestMetaAdsConnectionCommand command, CancellationToken cancellationToken)
    {
        var access = await currentAccess.GetAsync(cancellationToken);
        access.EnsureManagement();
        var team = access.RequireTeam(command.ManagerId);
        var settings = await db.Query<TeamSheet>().FirstOrDefaultAsync(t => t.Id == team, cancellationToken);

        if (settings?.SheetId is null)
            return Fail("Informe o link da planilha da equipe antes de testar.");
        if (sheets.CredentialEmail is null)
            return Fail("A chave da service account não está instalada no servidor (GoogleSheets:CredentialsPath).");

        try
        {
            var spreadsheet = await sheets.GetSpreadsheetAsync(settings.SheetId, cancellationToken);
            var active = spreadsheet.Tabs.Where(t => !settings.IsIgnoredTab(t)).ToList();
            var rows = await sheets.GetRowsAsync(settings.SheetId, active, cancellationToken);
            var tabs = SpreadsheetLeadRows.Read(active.Select(t => new SpreadsheetTab(t, rows[t])).ToList())
                .Select(t => new SheetTabCheckDto(t.Tab, true, t.Header == TabHeader.None ? [] : t.FirstRow,
                    t.MissingColumns, t.IsLeadTab))
                .ToList();

            var imported = tabs.Where(t => t.Imported).ToList();
            if (imported.Count == 0)
            {
                return new MetaAdsConnectionTestDto(false,
                    $"Planilha acessível, mas nenhuma aba tem leads com nome e telefone/e-mail. " +
                    $"Abas encontradas: {string.Join(", ", spreadsheet.Tabs)}.",
                    spreadsheet.Title, tabs);
            }

            var importedNames = string.Join(", ", imported.Select(t => t.Name));
            var withMissingColumns = imported.Count(t => t.MissingColumns.Count > 0);
            var message = withMissingColumns == 0
                ? $"Conexão OK: \"{spreadsheet.Title}\". Abas importadas: {importedNames}, com todas as colunas esperadas."
                : $"Conexão OK: \"{spreadsheet.Title}\". Abas importadas: {importedNames}. Atenção: há colunas opcionais ausentes em {withMissingColumns} delas.";
            return new MetaAdsConnectionTestDto(true, message, spreadsheet.Title, tabs);
        }
        catch (GoogleSheetsException ex)
        {
            return Fail(MetaAdsMessages.ForGoogleError(ex, sheets.CredentialEmail));
        }
    }

    private static MetaAdsConnectionTestDto Fail(string message) => new(false, message, null, []);
}

/// <summary>Comparação dos textos da planilha (nomes de coluna e respostas).</summary>
internal static class MetaAdsSheetColumns
{
    /// <summary>Sem acento, minúsculo e sem espaços nas pontas: "Número_do_WhatsApp " = "numero_do_whatsapp".</summary>
    public static string Normalize(string value)
    {
        var decomposed = value.Trim().ToLowerInvariant().Normalize(NormalizationForm.FormD);
        var builder = new StringBuilder(decomposed.Length);
        foreach (var c in decomposed)
            if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark) builder.Append(c);
        return builder.ToString().Normalize(NormalizationForm.FormC);
    }
}
