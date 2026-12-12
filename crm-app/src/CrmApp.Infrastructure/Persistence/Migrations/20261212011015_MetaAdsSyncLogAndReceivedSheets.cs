using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CrmApp.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class MetaAdsSyncLogAndReceivedSheets : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "SheetTitle",
                table: "TeamSheets",
                type: "nvarchar(300)",
                maxLength: 300,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "DriveCheckMessage",
                table: "MetaAdsSettings",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "DriveCheckedAt",
                table: "MetaAdsSettings",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Log",
                table: "LeadImports",
                type: "nvarchar(max)",
                maxLength: -1,
                nullable: false,
                defaultValue: "[]");

            migrationBuilder.CreateTable(
                name: "ReceivedSheets",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Title = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: false),
                    SharedByEmail = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: true),
                    SharedByName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    ReceivedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    ManagerId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    Note = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    Automatic = table.Column<bool>(type: "bit", nullable: false),
                    ResolvedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ReceivedSheets", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ReceivedSheets_Status",
                table: "ReceivedSheets",
                column: "Status");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ReceivedSheets");

            migrationBuilder.DropColumn(
                name: "SheetTitle",
                table: "TeamSheets");

            migrationBuilder.DropColumn(
                name: "DriveCheckMessage",
                table: "MetaAdsSettings");

            migrationBuilder.DropColumn(
                name: "DriveCheckedAt",
                table: "MetaAdsSettings");

            migrationBuilder.DropColumn(
                name: "Log",
                table: "LeadImports");
        }
    }
}
