import { afterEach, describe, expect, it, vi } from 'vitest'
import { useToasts } from './useToasts'

describe('useToasts', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('acrescenta e descarta avisos', () => {
    const { toasts, pushToast, dismissToast } = useToasts(60_000)

    pushToast('success', 'Planilha conectada.')
    pushToast('error', 'Falha na operação.')
    expect(toasts.value).toHaveLength(2)
    expect(toasts.value[0]?.message).toBe('Planilha conectada.')

    dismissToast(toasts.value[0]!.id)
    expect(toasts.value).toHaveLength(1)
    expect(toasts.value[0]?.tone).toBe('error')
  })

  it('remove o aviso automaticamente após o prazo', () => {
    vi.useFakeTimers()
    const { toasts, pushToast } = useToasts(1000)
    pushToast('info', 'Sessão confirmada.')
    expect(toasts.value).toHaveLength(1)
    vi.advanceTimersByTime(1001)
    expect(toasts.value).toHaveLength(0)
  })
})
