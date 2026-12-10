using System.Globalization;
using System.IO.Compression;
using System.Text;
using System.Xml;
using System.Xml.Linq;
using CrmApp.Application.Abstractions.Services;

namespace CrmApp.Infrastructure.Integrations.Spreadsheets;

/// <summary>
/// Lê planilhas do upload sem biblioteca externa: o .xlsx é um zip com XML (OpenXML, todas as abas, na ordem da pasta
/// de trabalho) e o .csv é texto separado por vírgula ou ponto e vírgula (Excel em português).
/// </summary>
internal sealed class SpreadsheetFileReader : ISpreadsheetFileReader
{
    private static readonly XNamespace Main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    private static readonly XNamespace Rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    private static readonly XNamespace PackageRel = "http://schemas.openxmlformats.org/package/2006/relationships";

    public IReadOnlyList<SpreadsheetTab> Read(string fileName, Stream content)
    {
        try
        {
            return fileName.EndsWith(".csv", StringComparison.OrdinalIgnoreCase)
                ? [ReadCsv(Path.GetFileNameWithoutExtension(fileName), content)]
                : ReadXlsx(content);
        }
        catch (Exception ex) when (ex is InvalidDataException or XmlException or KeyNotFoundException or FormatException
                                       or ArgumentException or IOException or InvalidCastException or NullReferenceException)
        {
            throw new SpreadsheetFormatException("Não foi possível ler o arquivo: confira se é uma planilha .xlsx ou .csv válida.");
        }
    }

    private static List<SpreadsheetTab> ReadXlsx(Stream content)
    {
        using var zip = new ZipArchive(content, ZipArchiveMode.Read, leaveOpen: true);
        var shared = ReadSharedStrings(zip);
        var workbook = LoadXml(zip, "xl/workbook.xml");
        var relations = LoadXml(zip, "xl/_rels/workbook.xml.rels").Root!.Elements(PackageRel + "Relationship")
            .ToDictionary(r => (string)r.Attribute("Id")!, r => (string)r.Attribute("Target")!);

        var tabs = new List<SpreadsheetTab>();
        foreach (var sheet in workbook.Root!.Element(Main + "sheets")?.Elements(Main + "sheet") ?? [])
        {
            var target = relations[(string)sheet.Attribute(Rel + "id")!];
            var path = target.StartsWith('/') ? target.TrimStart('/') : $"xl/{target}";
            tabs.Add(new SpreadsheetTab((string?)sheet.Attribute("name") ?? "Aba", ReadSheet(zip, path, shared)));
        }
        return tabs;
    }

    private static List<string> ReadSharedStrings(ZipArchive zip)
    {
        if (zip.GetEntry("xl/sharedStrings.xml") is null) return [];
        return LoadXml(zip, "xl/sharedStrings.xml").Root!.Elements(Main + "si")
            .Select(si => string.Concat(si.Descendants(Main + "t").Select(t => t.Value)))
            .ToList();
    }

    private static List<IReadOnlyList<string>> ReadSheet(ZipArchive zip, string path, List<string> shared)
    {
        var rows = new List<IReadOnlyList<string>>();
        using var stream = zip.GetEntry(path)?.Open() ?? throw new KeyNotFoundException(path);
        using var reader = XmlReader.Create(stream, new XmlReaderSettings { IgnoreWhitespace = true });
        reader.MoveToContent();
        while (!reader.EOF)
        {
            // Depois de ReadFrom o leitor já está no nó seguinte (muitas vezes o próximo <row>): não avançar de novo.
            if (reader.NodeType != XmlNodeType.Element || reader.LocalName != "row" || reader.NamespaceURI != Main.NamespaceName)
            {
                reader.Read();
                continue;
            }
            var row = (XElement)XNode.ReadFrom(reader);
            var cells = new SortedDictionary<int, string>();
            var next = 0;
            foreach (var cell in row.Elements(Main + "c"))
            {
                var column = (string?)cell.Attribute("r") is { } reference ? ColumnIndex(reference) : next;
                cells[column] = CellText(cell, shared);
                next = column + 1;
            }
            rows.Add(cells.Count == 0 ? [] : Enumerable.Range(0, cells.Keys.Max() + 1)
                .Select(i => cells.GetValueOrDefault(i, "")).ToList());
        }
        return rows;
    }

    private static string CellText(XElement cell, List<string> shared)
    {
        var type = (string?)cell.Attribute("t");
        var value = cell.Element(Main + "v")?.Value;
        return type switch
        {
            "s" when int.TryParse(value, out var index) && index < shared.Count => shared[index],
            "inlineStr" => string.Concat(cell.Descendants(Main + "t").Select(t => t.Value)),
            "b" => value == "1" ? "TRUE" : "FALSE",
            // Número grande (telefone digitado como número) pode vir em notação científica: "3.1991995120E10".
            null or "n" when value is not null && (value.Contains('E') || value.Contains('e')) &&
                             double.TryParse(value, NumberStyles.Float, CultureInfo.InvariantCulture, out var number)
                => number.ToString("0.##########", CultureInfo.InvariantCulture),
            _ => value ?? "",
        };
    }

    /// <summary>"C12" → 2 (base 0).</summary>
    private static int ColumnIndex(string reference)
    {
        var index = 0;
        foreach (var c in reference.TakeWhile(char.IsLetter)) index = index * 26 + (char.ToUpperInvariant(c) - 'A' + 1);
        return index - 1;
    }

    private static XDocument LoadXml(ZipArchive zip, string path)
    {
        using var stream = zip.GetEntry(path)?.Open() ?? throw new KeyNotFoundException(path);
        return XDocument.Load(stream);
    }

    private static SpreadsheetTab ReadCsv(string name, Stream content)
    {
        using var buffer = new MemoryStream();
        content.CopyTo(buffer);
        var bytes = buffer.ToArray();
        // Excel em português costuma salvar CSV em Windows-1252; UTF-8 inválido cai para Latin-1.
        string text;
        try
        {
            text = new UTF8Encoding(false, throwOnInvalidBytes: true).GetString(bytes).TrimStart('﻿');
        }
        catch (DecoderFallbackException)
        {
            text = Encoding.Latin1.GetString(bytes);
        }

        var firstLine = text.Split('\n', 2)[0];
        var delimiter = firstLine.Count(c => c == ';') > firstLine.Count(c => c == ',') ? ';' : ',';
        return new SpreadsheetTab(name, ParseCsv(text, delimiter));
    }

    private static List<IReadOnlyList<string>> ParseCsv(string text, char delimiter)
    {
        var rows = new List<IReadOnlyList<string>>();
        var row = new List<string>();
        var field = new StringBuilder();
        var quoted = false;
        for (var i = 0; i < text.Length; i++)
        {
            var c = text[i];
            if (quoted)
            {
                if (c == '"' && i + 1 < text.Length && text[i + 1] == '"') { field.Append('"'); i++; }
                else if (c == '"') quoted = false;
                else field.Append(c);
            }
            else if (c == '"') quoted = true;
            else if (c == delimiter) { row.Add(field.ToString()); field.Clear(); }
            else if (c == '\n')
            {
                row.Add(field.ToString().TrimEnd('\r'));
                field.Clear();
                rows.Add(row);
                row = [];
            }
            else field.Append(c);
        }
        if (field.Length > 0 || row.Count > 0)
        {
            row.Add(field.ToString().TrimEnd('\r'));
            rows.Add(row);
        }
        return rows;
    }
}
