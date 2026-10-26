import { describe, expect, it, vi } from 'vitest'
import type { AddonServices } from '../services/contracts'
import { createMemoryUiStorage } from '../services/uiStorage'
import { useAddonShell } from './useAddonShell'

function createServices(): AddonServices {
  return {
    auth: {
      signIn: vi.fn().mockResolvedValue({ name: 'Teste', email: 'teste@example.com' }),
      restoreSession: vi.fn().mockResolvedValue(null),
      getAccessToken: vi.fn().mockResolvedValue('token'),
      signOut: vi.fn().mockResolvedValue(undefined),
    },
    session: {
      check: vi.fn().mockResolvedValue({
        status: 'authenticated',
        tabTitle: 'SAC24',
        checkedAt: '10:30',
      }),
    },
    spreadsheet: {
      connect: vi.fn().mockResolvedValue({
        status: 'ready',
        id: 'sheet-1',
        name: 'sac-addon-sheet',
        error: null,
      }),
      clear: vi.fn().mockResolvedValue(undefined),
    },
    operation: {
      execute: vi.fn().mockImplementation(async (_context, _request, _scenario, onProgress) => {
        onProgress({ percent: 50, label: 'Extraindo', detail: 'Teste' })
        return { found: 3, valid: 3, skipped: 1, appended: 2, failed: 0 }
      }),
    },
  }
}

describe('useAddonShell', () => {
  it('bloqueia a execução até todas as conexões estarem prontas', async () => {
    const services = createServices()
    const shell = useAddonShell(services, createMemoryUiStorage())

    await shell.execute('violations')
    expect(services.operation.execute).not.toHaveBeenCalled()

    await shell.signIn()
    await shell.checkSacSession()
    await shell.connectSpreadsheet()

    expect(shell.prerequisitesReady.value).toBe(true)
    shell.updateFilters('violations', {
      ...shell.operations.violations.filters,
      violationTypes: ['401'],
      historyType: 'onlyOpen',
    })
    await shell.execute('violations')
    expect(services.operation.execute).toHaveBeenCalledOnce()
    expect(services.operation.execute).toHaveBeenCalledWith(
      {
        account: {
          error: null,
          profile: { name: 'Teste', email: 'teste@example.com' },
          status: 'ready',
        },
        spreadsheet: {
          error: null,
          id: 'sheet-1',
          name: 'sac-addon-sheet',
          status: 'ready',
        },
      },
      {
        operation: 'violations',
        filters: expect.objectContaining({ violationTypes: ['401'], historyType: 'onlyOpen' }),
      },
      'success',
      expect.any(Function),
    )
    expect(shell.operations.violations.status).toBe('success')
    expect(shell.operations.violations.summary?.appended).toBe(2)
  })

  it('apresenta falhas de autenticação sem criar uma sessão parcial', async () => {
    const services = createServices()
    vi.mocked(services.auth.signIn).mockRejectedValueOnce(new Error('OAuth indisponível'))
    const shell = useAddonShell(services, createMemoryUiStorage())

    await shell.signIn()

    expect(shell.account.status).toBe('error')
    expect(shell.account.profile).toBeNull()
    expect(shell.account.error).toBe('OAuth indisponível')
  })

  it('mantém o resumo parcial e exibe a causa da falha sem anunciar sucesso', async () => {
    const services = createServices()
    const summary = { found: 50096, valid: 50096, skipped: 0, appended: 36000, failed: 14096, error: 'Quota exceeded' }
    vi.mocked(services.operation.execute).mockResolvedValueOnce(summary)
    const shell = useAddonShell(services, createMemoryUiStorage())
    await shell.signIn()
    await shell.checkSacSession()
    await shell.connectSpreadsheet()
    await shell.execute('violations')

    expect(shell.operations.violations.status).toBe('error')
    expect(shell.operations.violations.summary).toEqual(summary)
    expect(shell.operations.violations.error).toBe('Quota exceeded')
    expect(shell.operations.violations.progress).toBeNull()
    expect(shell.activeOperation.value).toBeNull()
  })

  it('persiste filtros e o estado dos acordeões no armazenamento da interface', async () => {
    vi.useFakeTimers()
    try {
      const storage = createMemoryUiStorage()
      const shell = useAddonShell(createServices(), storage)

      shell.updateFilters('suspicious', {
        ...shell.operations.suspicious.filters,
        categories: ['jamming'],
      })
      shell.setAccordionOpen('violationsResolution', true)
      vi.advanceTimersByTime(300)

      const saved = await storage.load()
      expect(saved).not.toBeNull()
      expect(saved?.filters.suspicious).toMatchObject({ categories: ['jamming'] })
      expect(saved?.accordionOpen.violationsResolution).toBe(true)
      expect(saved?.accordionOpen.violations).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it('restaura filtros persistidos em uma nova instância', async () => {
    const storage = createMemoryUiStorage()
    await storage.save({
      version: 1,
      filters: {
        violations: {
          startDate: '2026-01-01',
          endDate: '2026-01-07',
          regions: [],
          locationIds: [],
          violationTypes: ['401'],
          historyType: 'onlyOpen',
          minDurationSeconds: 60,
          maxDurationSeconds: null,
        },
      },
      accordionOpen: { violations: false },
    })

    const shell = useAddonShell(createServices(), storage)
    await vi.waitFor(() => {
      expect(shell.operations.violations.filters.violationTypes).toEqual(['401'])
      expect(shell.operations.violations.filters.minDurationSeconds).toBe(60)
      expect(shell.operations.violations.filters.historyType).toBe('onlyOpen')
      expect(shell.accordionOpen.violations).toBe(false)
    })
  })
})
