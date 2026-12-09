using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CrmApp.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class TeamsAndRegionalManager : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "MetaAdsExtraTabs");

            migrationBuilder.DropIndex(
                name: "IX_RouletteDays_Date",
                table: "RouletteDays");

            migrationBuilder.DropIndex(
                name: "IX_Accounts_UserId",
                table: "Accounts");

            migrationBuilder.DropColumn(
                name: "LastSyncAt",
                table: "MetaAdsSettings");

            migrationBuilder.DropColumn(
                name: "LastSyncDuplicated",
                table: "MetaAdsSettings");

            migrationBuilder.DropColumn(
                name: "LastSyncErrors",
                table: "MetaAdsSettings");

            migrationBuilder.DropColumn(
                name: "LastSyncImported",
                table: "MetaAdsSettings");

            migrationBuilder.DropColumn(
                name: "LastSyncMessage",
                table: "MetaAdsSettings");

            migrationBuilder.DropColumn(
                name: "LastSyncMode",
                table: "MetaAdsSettings");

            migrationBuilder.DropColumn(
                name: "LastSyncProvider",
                table: "MetaAdsSettings");

            migrationBuilder.DropColumn(
                name: "MainTab",
                table: "MetaAdsSettings");

            migrationBuilder.DropColumn(
                name: "ServiceAccountEmail",
                table: "MetaAdsSettings");

            migrationBuilder.DropColumn(
                name: "SheetId",
                table: "MetaAdsSettings");

            migrationBuilder.AddColumn<string>(
                name: "ManagerId",
                table: "RouletteDays",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ManagerId",
                table: "Leads",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ManagerId",
                table: "LeadImports",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ManagerId",
                table: "Accounts",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "TeamSheets",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    SheetId = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    MainTab = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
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
                    table.PrimaryKey("PK_TeamSheets", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TeamSheets_Accounts_Id",
                        column: x => x.Id,
                        principalTable: "Accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "TeamSheetTabs",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Name = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Active = table.Column<bool>(type: "bit", nullable: false),
                    TeamSheetId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TeamSheetTabs", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TeamSheetTabs_TeamSheets_TeamSheetId",
                        column: x => x.TeamSheetId,
                        principalTable: "TeamSheets",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_RouletteDays_Date_ManagerId",
                table: "RouletteDays",
                columns: new[] { "Date", "ManagerId" },
                unique: true,
                filter: "[ManagerId] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_RouletteDays_ManagerId",
                table: "RouletteDays",
                column: "ManagerId");

            migrationBuilder.CreateIndex(
                name: "IX_Leads_ManagerId_StageId",
                table: "Leads",
                columns: new[] { "ManagerId", "StageId" });

            migrationBuilder.CreateIndex(
                name: "IX_Accounts_ManagerId",
                table: "Accounts",
                column: "ManagerId");

            migrationBuilder.CreateIndex(
                name: "IX_Accounts_UserId",
                table: "Accounts",
                column: "UserId",
                unique: true,
                filter: "[UserId] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_TeamSheetTabs_TeamSheetId",
                table: "TeamSheetTabs",
                column: "TeamSheetId");

            migrationBuilder.AddForeignKey(
                name: "FK_Accounts_Accounts_ManagerId",
                table: "Accounts",
                column: "ManagerId",
                principalTable: "Accounts",
                principalColumn: "Id");

            migrationBuilder.AddForeignKey(
                name: "FK_Leads_Accounts_ManagerId",
                table: "Leads",
                column: "ManagerId",
                principalTable: "Accounts",
                principalColumn: "Id");

            migrationBuilder.AddForeignKey(
                name: "FK_RouletteDays_Accounts_ManagerId",
                table: "RouletteDays",
                column: "ManagerId",
                principalTable: "Accounts",
                principalColumn: "Id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Accounts_Accounts_ManagerId",
                table: "Accounts");

            migrationBuilder.DropForeignKey(
                name: "FK_Leads_Accounts_ManagerId",
                table: "Leads");

            migrationBuilder.DropForeignKey(
                name: "FK_RouletteDays_Accounts_ManagerId",
                table: "RouletteDays");

            migrationBuilder.DropTable(
                name: "TeamSheetTabs");

            migrationBuilder.DropTable(
                name: "TeamSheets");

            migrationBuilder.DropIndex(
                name: "IX_RouletteDays_Date_ManagerId",
                table: "RouletteDays");

            migrationBuilder.DropIndex(
                name: "IX_RouletteDays_ManagerId",
                table: "RouletteDays");

            migrationBuilder.DropIndex(
                name: "IX_Leads_ManagerId_StageId",
                table: "Leads");

            migrationBuilder.DropIndex(
                name: "IX_Accounts_ManagerId",
                table: "Accounts");

            migrationBuilder.DropIndex(
                name: "IX_Accounts_UserId",
                table: "Accounts");

            migrationBuilder.DropColumn(
                name: "ManagerId",
                table: "RouletteDays");

            migrationBuilder.DropColumn(
                name: "ManagerId",
                table: "Leads");

            migrationBuilder.DropColumn(
                name: "ManagerId",
                table: "LeadImports");

            migrationBuilder.DropColumn(
                name: "ManagerId",
                table: "Accounts");

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "LastSyncAt",
                table: "MetaAdsSettings",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "LastSyncDuplicated",
                table: "MetaAdsSettings",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "LastSyncErrors",
                table: "MetaAdsSettings",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "LastSyncImported",
                table: "MetaAdsSettings",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "LastSyncMessage",
                table: "MetaAdsSettings",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "LastSyncMode",
                table: "MetaAdsSettings",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "LastSyncProvider",
                table: "MetaAdsSettings",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "MainTab",
                table: "MetaAdsSettings",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "ServiceAccountEmail",
                table: "MetaAdsSettings",
                type: "nvarchar(254)",
                maxLength: 254,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "SheetId",
                table: "MetaAdsSettings",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "MetaAdsExtraTabs",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Active = table.Column<bool>(type: "bit", nullable: false),
                    MetaAdsSettingsId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Name = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MetaAdsExtraTabs", x => x.Id);
                    table.ForeignKey(
                        name: "FK_MetaAdsExtraTabs_MetaAdsSettings_MetaAdsSettingsId",
                        column: x => x.MetaAdsSettingsId,
                        principalTable: "MetaAdsSettings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_RouletteDays_Date",
                table: "RouletteDays",
                column: "Date",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Accounts_UserId",
                table: "Accounts",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_MetaAdsExtraTabs_MetaAdsSettingsId",
                table: "MetaAdsExtraTabs",
                column: "MetaAdsSettingsId");
        }
    }
}
