import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/services/api'
import { createScheduleShift } from '@/services/agenda.service'
import { BROKERS, shift } from '@/test/factories'
import ScheduleShiftDialog from './schedule-shift-dialog'

vi.mock('@/services/agenda.service', () => ({ createScheduleShift: vi.fn() }))
const createMock = vi.mocked(createScheduleShift)

function renderDialog() {
  const onCreated = vi.fn()
  const onClose = vi.fn()
  render(<ScheduleShiftDialog brokers={BROKERS} initialDate="2026-12-12" onClose={onClose} onCreated={onCreated} />)
  return { onCreated, onClose, user: userEvent.setup() }
}

describe('Novo Turno de Escala', () => {
  it('abre com os campos do modelo e o horário padrão de 08:00 às 17:00', () => {
    renderDialog()

    expect(screen.getByRole('dialog', { name: 'Novo Turno de Escala' })).toBeInTheDocument()
    expect(screen.getByLabelText('Corretor Escalado')).toHaveValue('arthur-amaral')
    expect(screen.getByLabelText('Tipo de Escala')).toHaveValue('acao-externa')
    expect(screen.getByLabelText('Data do Plantão')).toHaveValue('2026-12-12')
    expect(screen.getByLabelText('Hora Início (Brasília)')).toHaveValue('08:00')
    expect(screen.getByLabelText('Hora Fim (Brasília)')).toHaveValue('17:00')
  })

  it('envia o turno para a API e devolve o turno criado', async () => {
    const created = shift({ kind: 'reuniao-mensal', brokerId: 'laura-muniz' })
    createMock.mockResolvedValue(created)
    const { user, onCreated } = renderDialog()

    await user.selectOptions(screen.getByLabelText('Corretor Escalado'), 'laura-muniz')
    await user.selectOptions(screen.getByLabelText('Tipo de Escala'), 'reuniao-mensal')
    await user.type(screen.getByLabelText('Descrição / Observações'), 'Panfletagem no shopping')
    await user.click(screen.getByRole('button', { name: 'Adicionar Turno' }))

    expect(createMock).toHaveBeenCalledWith({
      brokerId: 'laura-muniz',
      kind: 'reuniao-mensal',
      description: 'Panfletagem no shopping',
      date: '2026-12-12',
      startsAt: '08:00:00',
      endsAt: '17:00:00',
    })
    expect(onCreated).toHaveBeenCalledWith(created)
  })

  it('não envia quando o fim é antes do início', async () => {
    const { user } = renderDialog()
    const end = screen.getByLabelText('Hora Fim (Brasília)')

    await user.clear(end)
    await user.type(end, '07:00')
    await user.click(screen.getByRole('button', { name: 'Adicionar Turno' }))

    expect(screen.getByText('A hora de fim deve ser depois da hora de início.')).toBeInTheDocument()
    expect(createMock).not.toHaveBeenCalled()
  })

  it('mostra a mensagem da API quando o corretor já está escalado', async () => {
    const detail = 'O corretor já está escalado das 08:00 às 12:00 nesse dia.'
    createMock.mockImplementation(async () => {
      throw new ApiError(409, '/scheduleShifts', detail)
    })
    const { user, onCreated } = renderDialog()

    await user.click(screen.getByRole('button', { name: 'Adicionar Turno' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(detail)
    expect(onCreated).not.toHaveBeenCalled()
  })

  it('Cancelar fecha o modal', async () => {
    const { user, onClose } = renderDialog()

    await user.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(onClose).toHaveBeenCalled()
  })
})
