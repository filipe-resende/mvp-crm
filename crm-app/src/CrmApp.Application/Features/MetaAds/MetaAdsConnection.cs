using System.Globalization;
using System.Text;
using CrmApp.Application.Abstractions.Messaging;
using CrmApp.Application.Abstractions.Persistence;
using CrmApp.Application.Abstractions.Services;
using CrmApp.Application.Common;
using CrmApp.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CrmApp.Application.Features.MetaAds;

/// <summary>Resultado de uma aba no teste: se existe na planilha, o cabeçalho lido e as colunas esperadas ausentes.</summary>
public sealed record SheetTabCheckDto(string Name, bool Found, IReadOnlyList<string> Headers, IReadOnlyList<string> MissingColumns);

/// <summary>
/// Resultado do "Testar Conexão". <c>Success</c> = a planilha abriu com a chave do servidor e todas as abas ativas
/// existem; colunas ausentes aparecem em <c>MissingColumns</c> sem reprovar o teste (o mapeamento ainda é confirmado
/// com a planilha real).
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

        var tabNames = settings.ActiveTabs;

        try
        {
            var spreadsheet = await sheets.GetSpreadsheetAsync(settings.SheetId, cancellationToken);
            var tabs = new List<SheetTabCheckDto>();
            foreach (var name in tabNames)
            {
                // Comparação exata, como o Google: o nome da aba precisa estar igual ao da planilha.
                if (!spreadsheet.Tabs.Contains(name, StringComparer.Ordinal))
                {
                    tabs.Add(new SheetTabCheckDto(name, false, [], []));
                    continue;
                }
                var headers = await sheets.GetHeaderAsync(settings.SheetId, name, cancellationToken);
                tabs.Add(new SheetTabCheckDto(name, true, headers, MetaAdsSheetColumns.Missing(headers)));
            }

            var missingTabs = tabs.Where(t => !t.Found).Select(t => t.Name).ToList();
            if (missingTabs.Count > 0)
            {
                return new MetaAdsConnectionTestDto(false,
                    $"Planilha acessível, mas a(s) aba(s) {string.Join(", ", missingTabs)} não existe(m). " +
                    $"Abas encontradas: {string.Join(", ", spreadsheet.Tabs)}.",
                    spreadsheet.Title, tabs);
            }

            var withMissingColumns = tabs.Count(t => t.MissingColumns.Count > 0);
            var message = withMissingColumns == 0
                ? $"Conexão OK: \"{spreadsheet.Title}\" com {tabs.Count} aba(s) e todas as colunas esperadas."
                : $"Conexão OK: \"{spreadsheet.Title}\". Atenção: há colunas esperadas ausentes em {withMissingColumns} aba(s).";
            return new MetaAdsConnectionTestDto(true, message, spreadsheet.Title, tabs);
        }
        catch (GoogleSheetsException ex)
        {
            return Fail(MetaAdsMessages.ForGoogleError(ex, sheets.CredentialEmail));
        }
    }

    private static MetaAdsConnectionTestDto Fail(string message) => new(false, message, null, []);
}

/// <summary>Colunas da planilha do Meta Ads usadas no mapeamento (modelo "Sincronizar Planilha Google").</summary>
internal static class MetaAdsSheetColumns
{
    /// <summary>Cada item lista nomes aceitos para a mesma informação (o primeiro é o exibido).</summary>
    private static readonly string[][] Expected =
    [
        ["full_name"],
        ["número_do_whatsapp", "phone_number"],
        ["email"],
        ["campaign_name"],
        ["qual_o_seu_objetivo_?"],
        ["para_analise_de_financiamento"],
    ];

    public static IReadOnlyList<string> Missing(IReadOnlyList<string> headers)
    {
        var present = headers.Select(Normalize).ToHashSet();
        return Expected.Where(names => !names.Any(n => present.Contains(Normalize(n)))).Select(names => names[0]).ToList();
    }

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
