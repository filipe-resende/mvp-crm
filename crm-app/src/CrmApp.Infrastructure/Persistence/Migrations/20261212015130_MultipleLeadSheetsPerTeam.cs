using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CrmApp.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class MultipleLeadSheetsPerTeam : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "SourceSheetId",
                table: "Leads",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "LeadSheets",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    ManagerId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Title = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                    AddedBy = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    AddedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    LastSyncAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    LastSyncMode = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: true),
                    LastSyncProvider = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: true),
                    LastSyncImported = table.Column<int>(type: "int", nullable: true),
                    LastSyncDuplicated = table.Column<int>(type: "int", nullable: true),
                    LastSyncErrors = table.Column<int>(type: "int", nullable: true),
                    LastSyncMessage = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LeadSheets", x => x.Id);
                    table.ForeignKey(
                        name: "FK_LeadSheets_Accounts_ManagerId",
                        column: x => x.ManagerId,
                        principalTable: "Accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Leads_SourceSheetId",
                table: "Leads",
                column: "SourceSheetId",
                filter: "[SourceSheetId] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_LeadSheets_ManagerId",
                table: "LeadSheets",
                column: "ManagerId");

            // Até aqui cada equipe tinha uma planilha (TeamSheets.SheetId): ela vira a primeira planilha da equipe,
            // com o nome e a última leitura que já tinha.
            migrationBuilder.Sql("""
                INSERT INTO LeadSheets (Id, ManagerId, Title, AddedBy, AddedAt, LastSyncAt, LastSyncMode, LastSyncProvider,
                    LastSyncImported, LastSyncDuplicated, LastSyncErrors, LastSyncMessage)
                SELECT t.SheetId, t.Id, t.SheetTitle, 'link', COALESCE(t.LastSyncAt, SYSDATETIMEOFFSET()), t.LastSyncAt,
                    t.LastSyncMode, t.LastSyncProvider, t.LastSyncImported, t.LastSyncDuplicated, t.LastSyncErrors,
                    t.LastSyncMessage
                FROM TeamSheets t
                WHERE t.SheetId IS NOT NULL;
                """);

            // Planilhas recebidas por compartilhamento já ligadas a uma equipe e que não eram a do link.
            migrationBuilder.Sql("""
                INSERT INTO LeadSheets (Id, ManagerId, Title, AddedBy, AddedAt)
                SELECT r.Id, r.ManagerId, r.Title, 'compartilhamento', COALESCE(r.ResolvedAt, r.ReceivedAt)
                FROM ReceivedSheets r
                JOIN Accounts a ON a.Id = r.ManagerId
                WHERE r.Status = 'ligada' AND NOT EXISTS (SELECT 1 FROM LeadSheets l WHERE l.Id = r.Id);
                """);

            // Leads já importados da planilha do Meta: vieram da planilha que a equipe tinha (era uma só).
            migrationBuilder.Sql("""
                UPDATE l SET SourceSheetId = t.SheetId
                FROM Leads l
                JOIN TeamSheets t ON t.Id = l.ManagerId
                WHERE t.SheetId IS NOT NULL AND l.OriginId = 'meta-ads'
                    AND l.Notes LIKE 'Importado da planilha Meta Ads%';
                """);

            migrationBuilder.DropColumn(
                name: "SheetTitle",
                table: "TeamSheets");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "LeadSheets");

            migrationBuilder.DropIndex(
                name: "IX_Leads_SourceSheetId",
                table: "Leads");

            migrationBuilder.DropColumn(
                name: "SourceSheetId",
                table: "Leads");

            migrationBuilder.AddColumn<string>(
                name: "SheetTitle",
                table: "TeamSheets",
                type: "nvarchar(300)",
                maxLength: 300,
                nullable: true);
        }
    }
}
