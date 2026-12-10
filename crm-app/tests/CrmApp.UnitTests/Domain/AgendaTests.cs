using CrmApp.Domain.Common;
using CrmApp.Domain.Entities;
using static CrmApp.UnitTests.TestData;

namespace CrmApp.UnitTests.Domain;

public class AppointmentTests
{
    [Theory]
    [InlineData(6, 59)]
    [InlineData(22, 1)]
    public void Horario_fora_da_janela_de_07h_as_22h_e_recusado(int hour, int minute)
    {
        Assert.Throws<DomainException>(() =>
            new Appointment("ag", Visit("lead-1", "ana", At(10, hour, minute)), "agendada", At(1)));
    }

    [Fact]
    public void Compromissos_que_se_cruzam_se_sobrepoem()
    {
        var visit = new Appointment("ag", Visit("lead-1", "ana", At(10, 10), minutes: 60), "agendada", At(1));

        Assert.True(visit.Overlaps(At(10, 10, 30), At(10, 11, 30)));
        Assert.False(visit.Overlaps(At(10, 11), At(10, 12)));
    }

    [Fact]
    public void Compromisso_cancelado_nao_ocupa_horario()
    {
        var visit = new Appointment("ag", Visit("lead-1", "ana", At(10, 10)), "cancelada", At(1));

        Assert.False(visit.BlocksSchedule);
    }
}

public class ScheduleShiftTests
{
    private static ScheduleShift Shift(string id, int startHour, int endHour, int day = 10) =>
        new(id, "ana", "plantao-stand", null, new DateOnly(2026, 12, day), new TimeOnly(startHour, 0),
            new TimeOnly(endHour, 0), At(1));

    [Fact]
    public void Turno_com_fim_antes_do_inicio_e_recusado()
    {
        Assert.Throws<DomainException>(() => Shift("t1", 17, 8));
        Assert.Throws<DomainException>(() => Shift("t1", 8, 8));
    }

    [Fact]
    public void Tipo_de_escala_fora_do_catalogo_e_recusado()
    {
        Assert.Throws<DomainException>(() => new ScheduleShift("t1", "ana", "folga", null, new DateOnly(2026, 12, 10),
            new TimeOnly(8, 0), new TimeOnly(17, 0), At(1)));
    }

    [Fact]
    public void Descricao_em_branco_vira_nula()
    {
        var shift = new ScheduleShift("t1", "ana", "acao-externa", "   ", new DateOnly(2026, 12, 10),
            new TimeOnly(8, 0), new TimeOnly(17, 0), At(1));

        Assert.Null(shift.Description);
    }

    [Fact]
    public void Turnos_do_mesmo_dia_que_se_cruzam_se_sobrepoem()
    {
        Assert.True(Shift("t1", 8, 12).Overlaps(Shift("t2", 11, 17)));
        Assert.False(Shift("t1", 8, 12).Overlaps(Shift("t2", 12, 17)));
        Assert.False(Shift("t1", 8, 12).Overlaps(Shift("t2", 8, 12, day: 11)));
    }
}
