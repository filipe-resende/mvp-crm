using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CrmApp.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class RouletteDayIsActive : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "IsActive",
                table: "RouletteDays",
                type: "bit",
                nullable: false,
                defaultValue: true); // roletas existentes continuam ativas
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "IsActive",
                table: "RouletteDays");
        }
    }
}
