using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CrmApp.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class LeadImportBroker : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "BrokerId",
                table: "LeadImports",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_LeadImports_BrokerId",
                table: "LeadImports",
                column: "BrokerId");

            migrationBuilder.AddForeignKey(
                name: "FK_LeadImports_Brokers_BrokerId",
                table: "LeadImports",
                column: "BrokerId",
                principalTable: "Brokers",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_LeadImports_Brokers_BrokerId",
                table: "LeadImports");

            migrationBuilder.DropIndex(
                name: "IX_LeadImports_BrokerId",
                table: "LeadImports");

            migrationBuilder.DropColumn(
                name: "BrokerId",
                table: "LeadImports");
        }
    }
}
