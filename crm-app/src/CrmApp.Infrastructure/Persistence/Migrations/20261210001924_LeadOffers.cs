using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CrmApp.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class LeadOffers : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "OfferedAt",
                table: "Leads",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "OfferedToBrokerId",
                table: "Leads",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Leads_OfferedToBrokerId",
                table: "Leads",
                column: "OfferedToBrokerId",
                filter: "[OfferedToBrokerId] IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Leads_OfferedToBrokerId",
                table: "Leads");

            migrationBuilder.DropColumn(
                name: "OfferedAt",
                table: "Leads");

            migrationBuilder.DropColumn(
                name: "OfferedToBrokerId",
                table: "Leads");
        }
    }
}
