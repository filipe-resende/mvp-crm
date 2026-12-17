using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CrmApp.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class LeadEventActor : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ActorAccountId",
                table: "LeadEvents",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ActorName",
                table: "LeadEvents",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true);

            // Eventos de antes desta migration não guardaram o autor: não são do sistema, só não foram registrados.
            migrationBuilder.Sql("UPDATE LeadEvents SET ActorName = N'Não registrado'");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ActorAccountId",
                table: "LeadEvents");

            migrationBuilder.DropColumn(
                name: "ActorName",
                table: "LeadEvents");
        }
    }
}
