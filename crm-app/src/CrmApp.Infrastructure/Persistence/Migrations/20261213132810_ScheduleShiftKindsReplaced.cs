using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CrmApp.Infrastructure.Persistence.Migrations
{
    /// <summary>
    /// Os tipos de escala passam a ser ação externa, Blip, reunião mensal, espontâneo e outros. Os turnos de plantão
    /// (stand e online) viram "outros", com o tipo antigo no começo da descrição para não perder a informação.
    /// </summary>
    public partial class ScheduleShiftKindsReplaced : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                UPDATE [ScheduleShifts]
                SET [Description] = LEFT(
                        CASE [Kind] WHEN 'plantao-stand' THEN N'Plantão no Stand' ELSE N'Plantão Online' END
                        + CASE WHEN [Description] IS NULL THEN N'' ELSE N' · ' + [Description] END, 500),
                    [Kind] = 'outros'
                WHERE [Kind] IN ('plantao-stand', 'plantao-online');
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Sem volta: o tipo antigo ficou só no texto da descrição.
        }
    }
}
