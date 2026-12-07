using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CrmApp.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class ProposalMontadorFields : Migration
    {
        /// <summary>
        /// Campos do montador de propostas: "UnitDescription" ("unidade · tipologia") vira Unit + Typology, ganha
        /// ParkingSpaces, e o texto livre de bônus vira o booleano ItbiBonus (bônus só existe na tabela Caixa).
        /// Escrita à mão para converter as linhas existentes em vez de descartá-las.
        /// </summary>
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Unit",
                table: "Proposals",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "Typology",
                table: "Proposals",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ParkingSpaces",
                table: "Proposals",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "ItbiBonus",
                table: "Proposals",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.Sql("""
                UPDATE Proposals SET
                    Unit = LEFT(CASE WHEN CHARINDEX(N' · ', UnitDescription) > 0
                                     THEN LEFT(UnitDescription, CHARINDEX(N' · ', UnitDescription) - 1)
                                     ELSE UnitDescription END, 100),
                    Typology = CASE WHEN CHARINDEX(N' · ', UnitDescription) > 0
                                    THEN SUBSTRING(UnitDescription, CHARINDEX(N' · ', UnitDescription) + 3, 200)
                                    ELSE NULL END,
                    ItbiBonus = CASE WHEN Bonus IS NOT NULL AND [Table] = N'caixa' THEN 1 ELSE 0 END;
                """);

            migrationBuilder.DropColumn(
                name: "UnitDescription",
                table: "Proposals");

            migrationBuilder.DropColumn(
                name: "Bonus",
                table: "Proposals");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "UnitDescription",
                table: "Proposals",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "Bonus",
                table: "Proposals",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.Sql("""
                UPDATE Proposals SET
                    UnitDescription = LEFT(CASE WHEN Typology IS NULL THEN Unit ELSE Unit + N' · ' + Typology END, 200),
                    Bonus = CASE WHEN ItbiBonus = 1 THEN N'ITBI + Registro bonificados' ELSE NULL END;
                """);

            migrationBuilder.DropColumn(name: "Unit", table: "Proposals");
            migrationBuilder.DropColumn(name: "Typology", table: "Proposals");
            migrationBuilder.DropColumn(name: "ParkingSpaces", table: "Proposals");
            migrationBuilder.DropColumn(name: "ItbiBonus", table: "Proposals");
        }
    }
}
