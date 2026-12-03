import { describe, expect, it, vi } from 'vitest'
import type { ResolutionJournal } from './resolutionJournal'
import { executeSuspiciousResolution, executeViolationsResolution, journalKey } from './resolutionService'
import { suspiciousHeaders, violationHeaders } from '../types/addon'
import { createMemoryResolutionJournal } from './resolutionJournal'
import { suspiciousWorksheetConfig, violationsWorksheetConfig } from '../constants/managedWorksheets'

function blankViolationRow(): string[] {
  return Array.from({ length: violationHeaders.length }, () => '')
}

function violationRow(id: string, fields: { offenderId?: string; justification?: string; description?: string; initialDate?: string; endDate?: string; message?: string }): string[] {
  const row = blankViolationRow()
  row[0] = id
  row[violationHeaders.indexOf('OffenderId')] = fields.offenderId ?? `off-${id}`
  row[violationHeaders.indexOf('Solução')] = fields.justification ?? ''
  row[violationHeaders.indexOf('Descrição')] = fields.description ?? ''
  row[violationHeaders.indexOf('InitialDate')] = fields.initialDate ?? ''
  row[violationHeaders.indexOf('EndDate')] = fields.endDate ?? ''
  row[violationHeaders.indexOf('Message')] = fields.message ?? ''
  return row
}

function suspectRow(id: string, status = 'Procedente', description = 'x', message = ''): string[] {
  const row = Array.from({ length: suspiciousHeaders.length }, () => '')
  row[0] = id
  row[suspiciousHeaders.indexOf('Procedência')] = status
  row[suspiciousHeaders.indexOf('Justificativa')] = description
  row[suspiciousHeaders.indexOf('Message')] = message
  return row
}

function createDeps(writes: unknown, rows: string[][], journal?: ResolutionJournal) {
  const sheets = {
    ensureWorksheet: vi.fn().mockResolvedValue({ sheetId: 1, reset: false }),
    readRows: vi.fn().mockResolvedValue(rows),
    updateValues: vi.fn(async (_spreadsheetId: string, range: string, values: string[][]) => {
      const rowNumber = Number(/([0-9]+):[^:]+$/.exec(range)?.[1])
      const messageColumn = rows[0]?.indexOf('Message') ?? -1
      if (rowNumber >= 2 && messageColumn >= 0 && rows[rowNumber - 1]) {
        rows[rowNumber - 1][messageColumn] = values[0]?.[0] ?? ''
      }
    }),
  }
  return {
    sheets,
    writes: writes as never,
    journal: journal ?? createMemoryResolutionJournal(),
    sleep: vi.fn().mockResolvedValue(undefined),
  }
}

describe('executeViolationsResolution', () => {
  it('justifica e notifica cada linha válida e grava Success na coluna Message', async () => {
    const writes = {
      justifyViolations: vi.fn().mockResolvedValue(undefined),
      notifyViolations: vi.fn().mockResolvedValue(undefined),
    }
    const deps = createDeps(writes, [
      [...violationHeaders],
      violationRow('1', { justification: 'Procedente', description: 'Desc', initialDate: '2026-09-25 10:00:00', endDate: '2026-09-25 11:00:00' }),
    ])
    expect(await executeViolationsResolution('sheet-1', { action: 'justifyAndNotify' }, deps, vi.fn())).toEqual({
      found: 1, valid: 1, skipped: 0, appended: 1, failed: 0,
    })
    expect(writes.justifyViolations).toHaveBeenCalledOnce()
    expect(writes.notifyViolations).toHaveBeenCalledOnce()
    expect(deps.sleep).toHaveBeenCalledOnce()
    expect(deps.sleep).toHaveBeenCalledWith(2000)
    expect(deps.sheets.ensureWorksheet).toHaveBeenCalledWith('sheet-1', violationsWorksheetConfig)
    expect(deps.sheets.readRows).toHaveBeenCalledWith('sheet-1', 'Violações')
    expect(deps.sheets.updateValues).toHaveBeenCalledWith('sheet-1', "'Violações'!P2:P2", [['Success']])
  })

  it('não justifica linhas sem OffenderId e grava na Mensagem de Erro', async () => {
    const writes = {
      justifyViolations: vi.fn(),
      notifyViolations: vi.fn(),
    }
    const deps = createDeps(writes, [
      [...violationHeaders],
      violationRow('1', { offenderId: '', justification: 'Não procedente', description: 'Desc' }),
    ])

    expect(await executeViolationsResolution('sheet-1', { action: 'justifyOnly' }, deps, vi.fn())).toMatchObject({
      found: 1, valid: 0, appended: 0, failed: 0,
    })
    expect(writes.justifyViolations).not.toHaveBeenCalled()
    expect(deps.sheets.updateValues).toHaveBeenCalledWith('sheet-1', "'Violações'!P2:P2", [['OffenderId ausente']])
  })

  it('não executa linhas com Solução inválida ou ausente e grava na Mensagem de Erro', async () => {
    const writes = {
      justifyViolations: vi.fn(),
      notifyViolations: vi.fn(),
    }
    const deps = createDeps(writes, [
      [...violationHeaders],
      violationRow('1', { justification: 'Opção Invalida', description: 'Desc' }),
      violationRow('2', { justification: '', description: 'Desc' }),
    ])

    expect(await executeViolationsResolution('sheet-1', { action: 'justifyAndNotify' }, deps, vi.fn())).toMatchObject({
      found: 2, valid: 0, appended: 0, failed: 0,
    })
    expect(writes.justifyViolations).not.toHaveBeenCalled()
    expect(deps.sheets.updateValues).toHaveBeenNthCalledWith(1, 'sheet-1', "'Violações'!P2:P2", [
      ['Solução ausente ou inválida'],
    ])
    expect(deps.sheets.updateValues).toHaveBeenNthCalledWith(2, 'sheet-1', "'Violações'!P3:P3", [
      ['Solução ausente ou inválida'],
    ])
  })

  it('aceita Efeito reflexão como solução suportada', async () => {
    const writes = { justifyViolations: vi.fn().mockResolvedValue(undefined) }
    const deps = createDeps(writes, [
      [...violationHeaders],
      violationRow('1', { justification: 'Efeito reflexão', description: 'Desc' }),
    ])

    await expect(executeViolationsResolution('sheet-1', { action: 'justifyOnly' }, deps, vi.fn())).resolves.toMatchObject({
      valid: 1,
      appended: 1,
      failed: 0,
    })
    expect(writes.justifyViolations).toHaveBeenCalledWith(expect.objectContaining({ status: 'Efeito reflexão' }))
  })

  it('não executa linhas com Descrição ausente e grava na Mensagem de Erro', async () => {
    const writes = {
      justifyViolations: vi.fn(),
      notifyViolations: vi.fn(),
    }
    const deps = createDeps(writes, [
      [...violationHeaders],
      violationRow('1', { justification: 'Procedente', description: '' }),
    ])

    expect(await executeViolationsResolution('sheet-1', { action: 'justifyAndNotify' }, deps, vi.fn())).toMatchObject({
      found: 1, valid: 0, appended: 0, failed: 0,
    })
    expect(writes.justifyViolations).not.toHaveBeenCalled()
    expect(deps.sheets.updateValues).toHaveBeenCalledWith('sheet-1', "'Violações'!P2:P2", [
      ['Descrição ausente'],
    ])
  })

  it('ignora linhas onde Solução e Descrição estão vazias sem gerar erro', async () => {
    const writes = {
      justifyViolations: vi.fn().mockResolvedValue(undefined),
      notifyViolations: vi.fn().mockResolvedValue(undefined),
    }
    const deps = createDeps(writes, [
      [...violationHeaders],
      violationRow('1', { justification: '', description: '' }),
      violationRow('2', { justification: 'Procedente', description: 'Desc', initialDate: '2026-09-25 10:00:00' }),
    ])

    expect(await executeViolationsResolution('sheet-1', { action: 'justifyAndNotify' }, deps, vi.fn())).toMatchObject({
      found: 1, valid: 1, appended: 1, failed: 0,
    })
    expect(writes.justifyViolations).toHaveBeenCalledOnce()
    expect(writes.justifyViolations).toHaveBeenCalledWith(expect.objectContaining({ violationIds: ['2'], offenderIds: ['off-2'] }))
    expect(deps.sheets.updateValues).toHaveBeenCalledOnce()
    expect(deps.sheets.updateValues).toHaveBeenCalledWith('sheet-1', "'Violações'!P3:P3", [['Success']])
  })

  it('não grava um intervalo inválido quando a aba contém somente o cabeçalho', async () => {
    const writes = {
      justifyViolations: vi.fn(),
      notifyViolations: vi.fn(),
    }
    const deps = createDeps(writes, [[...violationHeaders]])

    expect(await executeViolationsResolution('sheet-1', { action: 'justifyAndNotify' }, deps, vi.fn())).toEqual({
      found: 0, valid: 0, skipped: 0, appended: 0, failed: 0,
    })
    expect(deps.sheets.updateValues).not.toHaveBeenCalled()
  })

  it('repete somente a etapa pendente após falha parcial de notificação', async () => {
    const writes = {
      justifyViolations: vi.fn().mockResolvedValue(undefined),
      notifyViolations: vi.fn().mockRejectedValueOnce(new Error('falha')),
    }
    const rows = [[...violationHeaders], violationRow('1', { justification: 'Procedente', description: 'Desc', initialDate: '2026-09-25 10:00:00' })]
    const journal = createMemoryResolutionJournal()

    const first = createDeps(writes, rows, journal)
    expect(await executeViolationsResolution('sheet-1', { action: 'justifyAndNotify' }, first, vi.fn())).toMatchObject({
      found: 1, valid: 1, appended: 0, failed: 1,
    })
    expect(writes.justifyViolations).toHaveBeenCalledOnce()

    writes.notifyViolations.mockResolvedValue(undefined)
    rows[1][violationHeaders.indexOf('Message')] = ''
    const second = createDeps(writes, rows, journal)
    expect(await executeViolationsResolution('sheet-1', { action: 'justifyAndNotify' }, second, vi.fn())).toMatchObject({
      found: 1, valid: 1, appended: 1, failed: 0,
    })
    expect(writes.justifyViolations).toHaveBeenCalledOnce()
    expect(writes.notifyViolations).toHaveBeenCalledTimes(2)
  })

  it('falha parcial em justifyAndNotify grava o erro e não Success', async () => {
    const writes = {
      justifyViolations: vi.fn().mockResolvedValue(undefined),
      notifyViolations: vi.fn().mockRejectedValueOnce(new Error('Falha no notify')),
    }
    const rows = [[...violationHeaders], violationRow('1', { justification: 'Procedente', description: 'Desc', initialDate: '2026-09-25 10:00:00' })]
    const deps = createDeps(writes, rows)

    const summary = await executeViolationsResolution('sheet-1', { action: 'justifyAndNotify' }, deps, vi.fn())

    expect(writes.justifyViolations).toHaveBeenCalledOnce()
    expect(deps.sheets.updateValues).toHaveBeenCalledWith('sheet-1', "'Violações'!P2:P2", [['Falha no notify']])
    expect(summary.error).not.toContain('Checagem Manual')
  })

  it('linha com Message preenchida é bloqueada, preservada e não chama o SAC24', async () => {
    const writes = {
      justifyViolations: vi.fn(),
      notifyViolations: vi.fn(),
    }
    const deps = createDeps(writes, [
      [...violationHeaders],
      violationRow('1', { justification: 'Procedente', description: 'Desc', message: 'Erro anterior' }),
    ])

    const summary = await executeViolationsResolution('sheet-1', { action: 'justifyAndNotify' }, deps, vi.fn())
    expect(summary).toMatchObject({ found: 1, valid: 0, skipped: 1, appended: 0, failed: 0 })
    expect(writes.justifyViolations).not.toHaveBeenCalled()
    expect(writes.notifyViolations).not.toHaveBeenCalled()
    expect(deps.sheets.updateValues).not.toHaveBeenCalled()
  })

  it('mudança de ação não desbloqueia linha com Message preenchida', async () => {
    const writes = {
      justifyViolations: vi.fn(),
      notifyViolations: vi.fn(),
    }
    const deps = createDeps(writes, [
      [...violationHeaders],
      violationRow('1', { justification: '', description: 'Desc', message: 'Erro anterior' }),
    ])

    const summary = await executeViolationsResolution('sheet-1', { action: 'notifyOnly' }, deps, vi.fn())
    expect(summary).toMatchObject({ found: 1, valid: 0, skipped: 1, appended: 0, failed: 0 })
    expect(writes.notifyViolations).not.toHaveBeenCalled()
    expect(deps.sheets.updateValues).not.toHaveBeenCalled()
  })

  it('trata Message com somente espaços como vazia e elegível', async () => {
    const writes = { justifyViolations: vi.fn().mockResolvedValue(undefined) }
    const deps = createDeps(writes, [
      [...violationHeaders],
      violationRow('1', { justification: 'Procedente', description: 'Desc', message: '   ' }),
    ])

    const summary = await executeViolationsResolution('sheet-1', { action: 'justifyOnly' }, deps, vi.fn())

    expect(summary).toMatchObject({ valid: 1, appended: 1, skipped: 0 })
    expect(writes.justifyViolations).toHaveBeenCalledOnce()
    expect(deps.sheets.updateValues).toHaveBeenCalledWith('sheet-1', "'Violações'!P2:P2", [['Success']])
  })

  it('limpar manualmente a Message permite nova tentativa reaproveitando etapas do journal', async () => {
    const writes = {
      justifyViolations: vi.fn().mockResolvedValue(undefined),
      notifyViolations: vi.fn().mockRejectedValueOnce(new Error('Network drop')),
    }
    const journal = createMemoryResolutionJournal()
    const rowsWithFailure = [
      [...violationHeaders],
      violationRow('1', { justification: 'Procedente', description: 'Desc', initialDate: '2026-09-25 10:00:00' }),
    ]

    await executeViolationsResolution('sheet-1', { action: 'justifyAndNotify' }, createDeps(writes, rowsWithFailure, journal), vi.fn())
    expect(writes.justifyViolations).toHaveBeenCalledOnce()
    expect(writes.notifyViolations).toHaveBeenCalledOnce()

    // Now message is cleared manually (empty string) and rerun
    writes.notifyViolations.mockResolvedValue(undefined)
    const rowsCleared = [
      [...violationHeaders],
      violationRow('1', { justification: 'Procedente', description: 'Desc', initialDate: '2026-09-25 10:00:00', message: '' }),
    ]
    const secondSummary = await executeViolationsResolution('sheet-1', { action: 'justifyAndNotify' }, createDeps(writes, rowsCleared, journal), vi.fn())
    expect(secondSummary).toMatchObject({ appended: 1, failed: 0 })
    expect(writes.justifyViolations).toHaveBeenCalledOnce() // Not called again!
    expect(writes.notifyViolations).toHaveBeenCalledTimes(2)
  })

  it('linha com todas as etapas já registradas no journal grava Success sem chamar SAC24', async () => {
    const writes = {
      justifyViolations: vi.fn().mockResolvedValue(undefined),
      notifyViolations: vi.fn().mockResolvedValue(undefined),
    }
    const journal = createMemoryResolutionJournal()
    const rows = [
      [...violationHeaders],
      violationRow('1', { justification: 'Procedente', description: 'Desc', initialDate: '2026-09-25 10:00:00', message: '' }),
    ]

    await executeViolationsResolution('sheet-1', { action: 'justifyAndNotify' }, createDeps(writes, rows, journal), vi.fn())
    writes.justifyViolations.mockClear()
    writes.notifyViolations.mockClear()
    rows[1][violationHeaders.indexOf('Message')] = ''

    const deps = createDeps(writes, rows, journal)
    const summary = await executeViolationsResolution('sheet-1', { action: 'justifyAndNotify' }, deps, vi.fn())
    expect(summary).toMatchObject({ appended: 0, skipped: 1, failed: 0 })
    expect(writes.justifyViolations).not.toHaveBeenCalled()
    expect(writes.notifyViolations).not.toHaveBeenCalled()
    expect(deps.sheets.updateValues).toHaveBeenCalledWith('sheet-1', "'Violações'!P2:P2", [['Success']])
  })

  it('erro de timeout grava Checagem Manual na coluna Message', async () => {
    const timeoutErr = Object.assign(new Error('Tempo limite'), { kind: 'timeout' })
    const writes = {
      justifyViolations: vi.fn().mockRejectedValue(timeoutErr),
      notifyViolations: vi.fn(),
    }
    const deps = createDeps(writes, [
      [...violationHeaders],
      violationRow('1', { justification: 'Procedente', description: 'Desc' }),
    ])

    const summary = await executeViolationsResolution('sheet-1', { action: 'justifyAndNotify' }, deps, vi.fn())
    expect(summary).toMatchObject({ failed: 1 })
    expect(summary.error).toContain('Checagem Manual')
    expect(writes.notifyViolations).not.toHaveBeenCalled()
    expect(deps.sheets.updateValues).toHaveBeenCalledWith('sheet-1', "'Violações'!P2:P2", [['Checagem Manual']])

    await executeViolationsResolution('sheet-1', { action: 'justifyAndNotify' }, deps, vi.fn())
    expect(writes.justifyViolations).toHaveBeenCalledOnce()
    expect(deps.sheets.updateValues).toHaveBeenCalledOnce()
  })

  it('timeout na notificação preserva a justificativa confirmada e não marca a notificação', async () => {
    const timeoutError = Object.assign(new Error('Tempo limite'), { kind: 'timeout' })
    const writes = {
      justifyViolations: vi.fn().mockResolvedValue(undefined),
      notifyViolations: vi.fn().mockRejectedValue(timeoutError),
    }
    const journal = createMemoryResolutionJournal()
    const deps = createDeps(writes, [
      [...violationHeaders],
      violationRow('1', {
        justification: 'Procedente',
        description: 'Desc',
        initialDate: '2026-09-25 10:00:00',
        endDate: '2026-09-25 11:00:00',
      }),
    ], journal)

    const summary = await executeViolationsResolution('sheet-1', { action: 'justifyAndNotify' }, deps, vi.fn())

    expect(summary).toMatchObject({ appended: 0, failed: 1, error: expect.stringContaining('Checagem Manual') })
    expect(deps.sheets.updateValues).toHaveBeenCalledWith('sheet-1', "'Violações'!P2:P2", [['Checagem Manual']])
    expect(await journal.isDone(
      journalKey('sheet-1', 'Violações', '1', 'justify'),
      'justify:Procedente|Desc|2026-09-25 10:00:00|2026-09-25 11:00:00',
    )).toBe(true)
    expect(await journal.isDone(
      journalKey('sheet-1', 'Violações', '1', 'notify'),
      'notify:Ocorrência Procedente\nDesc|2026-09-25 10:00:00|2026-09-25 11:00:00',
    )).toBe(false)
  })

  it('falha ao gravar na planilha interrompe execuções seguintes e preserva o journal', async () => {
    const writes = {
      justifyViolations: vi.fn().mockResolvedValue(undefined),
      notifyViolations: vi.fn().mockResolvedValue(undefined),
    }
    const journal = createMemoryResolutionJournal()
    const deps = createDeps(writes, [
      [...violationHeaders],
      violationRow('1', { justification: 'Procedente', description: 'Desc 1', initialDate: '2026-09-25 10:00:00', endDate: '2026-09-25 11:00:00' }),
      violationRow('2', { justification: 'Procedente', description: 'Desc 2', initialDate: '2026-09-25 10:00:00', endDate: '2026-09-25 11:00:00' }),
    ], journal)

    deps.sheets.updateValues.mockRejectedValueOnce(new Error('Sheets API Error'))

    await expect(executeViolationsResolution('sheet-1', { action: 'justifyAndNotify' }, deps, vi.fn())).rejects.toThrow('Sheets API Error')
    expect(writes.justifyViolations).toHaveBeenCalledTimes(1)
    expect(writes.justifyViolations).toHaveBeenCalledWith(expect.objectContaining({ violationIds: ['1'] }))
    expect(await journal.isDone(
      journalKey('sheet-1', 'Violações', '1', 'justify'),
      'justify:Procedente|Desc 1|2026-09-25 10:00:00|2026-09-25 11:00:00',
    )).toBe(true)
  })

  it('falha ao gravar o journal registra a linha e interrompe execuções seguintes', async () => {
    const writes = { justifyViolations: vi.fn().mockResolvedValue(undefined) }
    const journalError = Object.assign(new Error('Não foi possível gravar o journal de resolução.'), {
      kind: 'journal-storage',
    })
    const journal: ResolutionJournal = {
      isDone: vi.fn().mockResolvedValue(false),
      markDone: vi.fn().mockRejectedValue(journalError),
    }
    const deps = createDeps(writes, [
      [...violationHeaders],
      violationRow('1', { justification: 'Procedente', description: 'Desc 1' }),
      violationRow('2', { justification: 'Procedente', description: 'Desc 2' }),
    ], journal)

    await expect(executeViolationsResolution('sheet-1', { action: 'justifyOnly' }, deps, vi.fn()))
      .rejects.toMatchObject({ kind: 'journal-storage' })

    expect(writes.justifyViolations).toHaveBeenCalledTimes(1)
    expect(deps.sheets.updateValues).toHaveBeenCalledWith('sheet-1', "'Violações'!P2:P2", [
      ['Não foi possível gravar o journal de resolução.'],
    ])
  })

  it('repete a justificativa quando uma data enviada ao SAC muda', async () => {
    const writes = { justifyViolations: vi.fn().mockResolvedValue(undefined) }
    const journal = createMemoryResolutionJournal()
    const rows = [
      [...violationHeaders],
      violationRow('1', {
        justification: 'Procedente',
        description: 'Desc',
        initialDate: '2026-09-25 10:00:00',
        endDate: '2026-09-25 11:00:00',
      }),
    ]

    await executeViolationsResolution('sheet-1', { action: 'justifyOnly' }, createDeps(writes, rows, journal), vi.fn())
    rows[1][violationHeaders.indexOf('Message')] = ''
    rows[1][violationHeaders.indexOf('EndDate')] = '2026-09-25 12:00:00'
    await executeViolationsResolution('sheet-1', { action: 'justifyOnly' }, createDeps(writes, rows, journal), vi.fn())

    expect(writes.justifyViolations).toHaveBeenCalledTimes(2)
    expect(writes.justifyViolations).toHaveBeenLastCalledWith(expect.objectContaining({
      dateEnd: '2026-09-25 12:00:00',
    }))
  })

  it('no modo notifyOnly dispensa a Solução', async () => {
    const writes = { notifyViolations: vi.fn().mockResolvedValue(undefined) }
    const deps = createDeps(writes, [[...violationHeaders], violationRow('1', { description: 'apenas notificação' })])
    expect(await executeViolationsResolution('sheet-1', { action: 'notifyOnly' }, deps, vi.fn())).toMatchObject({
      found: 1, valid: 1, appended: 1, failed: 0,
    })
    expect(writes.notifyViolations).toHaveBeenCalledOnce()
    expect(deps.sheets.updateValues).toHaveBeenCalledWith('sheet-1', "'Violações'!P2:P2", [['Success']])
  })

  it('uma segunda execução lê a Message gravada na primeira e bloqueia a linha', async () => {
    const writes = {
      justifyViolations: vi.fn().mockResolvedValue(undefined),
      notifyViolations: vi.fn().mockResolvedValue(undefined),
    }
    const rows = [[...violationHeaders], violationRow('1', { justification: 'Procedente', description: 'D' })]
    const journal = createMemoryResolutionJournal()
    const deps = createDeps(writes, rows, journal)
    expect(await executeViolationsResolution('sheet-1', { action: 'justifyAndNotify' }, deps, vi.fn())).toMatchObject({ appended: 1, skipped: 0 })
    expect(rows[1][violationHeaders.indexOf('Message')]).toBe('Success')
    expect(await executeViolationsResolution('sheet-1', { action: 'justifyAndNotify' }, deps, vi.fn())).toMatchObject({
      appended: 0,
      skipped: 1,
      error: expect.stringContaining('já possuem Message'),
    })
    expect(writes.justifyViolations).toHaveBeenCalledOnce()
  })
})

describe('executeSuspiciousResolution', () => {
  it('trata eventos válidos mapeando os status e grava Success na coluna Message', async () => {
    const writes = { handleSuspicious: vi.fn().mockResolvedValue(undefined) }
    const deps = createDeps(writes, [
      [...suspiciousHeaders],
      suspectRow('e1', 'Procedente', 'desc 1'),
      suspectRow('e2', 'Não procedente', 'desc 2'),
      suspectRow('e3', 'Inconclusiva', 'desc 3'),
    ])
    expect(await executeSuspiciousResolution('sheet-1', {}, deps, vi.fn())).toMatchObject({
      found: 3, valid: 3, appended: 3, failed: 0,
    })
    expect(deps.sheets.ensureWorksheet).toHaveBeenCalledWith('sheet-1', suspiciousWorksheetConfig)
    expect(deps.sheets.readRows).toHaveBeenCalledWith('sheet-1', 'Jammers')
    expect(writes.handleSuspicious).toHaveBeenNthCalledWith(1, 'e1', 'SUBSTANTIATED', 'desc 1')
    expect(writes.handleSuspicious).toHaveBeenNthCalledWith(2, 'e2', 'UNSUBSTANTIATED', 'desc 2')
    expect(writes.handleSuspicious).toHaveBeenNthCalledWith(3, 'e3', 'INCONCLUSIVE', 'desc 3')
    expect(deps.sleep).toHaveBeenCalledTimes(2)
    expect(deps.sleep).toHaveBeenNthCalledWith(1, 2000)
    expect(deps.sleep).toHaveBeenNthCalledWith(2, 2000)
    expect(deps.sheets.updateValues).toHaveBeenNthCalledWith(1, 'sheet-1', "'Jammers'!U2:U2", [['Success']])
    expect(deps.sheets.updateValues).toHaveBeenNthCalledWith(2, 'sheet-1', "'Jammers'!U3:U3", [['Success']])
    expect(deps.sheets.updateValues).toHaveBeenNthCalledWith(3, 'sheet-1', "'Jammers'!U4:U4", [['Success']])
  })

  it('não executa linhas com Procedência ausente ou inválida e grava na Mensagem de Erro', async () => {
    const writes = { handleSuspicious: vi.fn() }
    const deps = createDeps(writes, [
      [...suspiciousHeaders],
      suspectRow('e1', 'DESCONHECIDO', 'justificativa'),
      suspectRow('e2', '', 'justificativa'),
    ])
    expect(await executeSuspiciousResolution('sheet-1', {}, deps, vi.fn())).toMatchObject({
      found: 2, valid: 0, appended: 0, failed: 0,
    })
    expect(writes.handleSuspicious).not.toHaveBeenCalled()
    expect(deps.sheets.updateValues).toHaveBeenNthCalledWith(1, 'sheet-1', "'Jammers'!U2:U2", [
      ['Procedência ausente ou inválida'],
    ])
    expect(deps.sheets.updateValues).toHaveBeenNthCalledWith(2, 'sheet-1', "'Jammers'!U3:U3", [
      ['Procedência ausente ou inválida'],
    ])
  })

  it('rejeita propriedades do protótipo como Procedência ausente ou inválida', async () => {
    const writes = { handleSuspicious: vi.fn() }
    const deps = createDeps(writes, [
      [...suspiciousHeaders],
      suspectRow('e1', 'constructor', 'justificativa'),
      suspectRow('e2', 'toString', 'justificativa'),
      suspectRow('e3', '__proto__', 'justificativa'),
    ])

    expect(await executeSuspiciousResolution('sheet-1', {}, deps, vi.fn())).toMatchObject({
      found: 3, valid: 0, appended: 0, failed: 0,
    })
    expect(writes.handleSuspicious).not.toHaveBeenCalled()
    expect(deps.sheets.updateValues).toHaveBeenNthCalledWith(1, 'sheet-1', "'Jammers'!U2:U2", [
      ['Procedência ausente ou inválida'],
    ])
    expect(deps.sheets.updateValues).toHaveBeenNthCalledWith(2, 'sheet-1', "'Jammers'!U3:U3", [
      ['Procedência ausente ou inválida'],
    ])
    expect(deps.sheets.updateValues).toHaveBeenNthCalledWith(3, 'sheet-1', "'Jammers'!U4:U4", [
      ['Procedência ausente ou inválida'],
    ])
  })

  it('não executa linhas com Justificativa ausente e grava na Mensagem de Erro', async () => {
    const writes = { handleSuspicious: vi.fn() }
    const deps = createDeps(writes, [
      [...suspiciousHeaders],
      suspectRow('e1', 'Procedente', ''),
    ])
    expect(await executeSuspiciousResolution('sheet-1', {}, deps, vi.fn())).toMatchObject({
      found: 1, valid: 0, appended: 0, failed: 0,
    })
    expect(writes.handleSuspicious).not.toHaveBeenCalled()
    expect(deps.sheets.updateValues).toHaveBeenCalledWith('sheet-1', "'Jammers'!U2:U2", [
      ['Justificativa ausente'],
    ])
  })

  it('grava mensagem de erro na planilha quando a API do SAC24 falhar', async () => {
    const writes = { handleSuspicious: vi.fn().mockRejectedValue(new Error('Erro no SAC24')) }
    const deps = createDeps(writes, [
      [...suspiciousHeaders],
      suspectRow('e1', 'Procedente', 'desc'),
    ])
    expect(await executeSuspiciousResolution('sheet-1', {}, deps, vi.fn())).toMatchObject({
      found: 1, valid: 1, appended: 0, failed: 1,
    })
    expect(deps.sheets.updateValues).toHaveBeenCalledWith('sheet-1', "'Jammers'!U2:U2", [
      ['Erro no SAC24'],
    ])
  })

  it('uma segunda execução de jammers respeita a Message gravada na primeira', async () => {
    const writes = { handleSuspicious: vi.fn().mockResolvedValue(undefined) }
    const rows = [[...suspiciousHeaders], suspectRow('e1')]
    const journal = createMemoryResolutionJournal()
    expect(await executeSuspiciousResolution('sheet-1', {}, createDeps(writes, rows, journal), vi.fn())).toMatchObject({ appended: 1, skipped: 0 })
    expect(await executeSuspiciousResolution('sheet-1', {}, createDeps(writes, rows, journal), vi.fn())).toMatchObject({ appended: 0, skipped: 1 })
    expect(writes.handleSuspicious).toHaveBeenCalledOnce()
  })

  it('linha com todas as etapas já registradas no journal grava Success sem chamar SAC24', async () => {
    const writes = { handleSuspicious: vi.fn() }
    const journal = createMemoryResolutionJournal()
    const hash = 'SUBSTANTIATED|desc'
    await journal.markDone(journalKey('sheet-1', 'Jammers', 'e1', 'handle'), hash)

    const deps = createDeps(writes, [
      [...suspiciousHeaders],
      suspectRow('e1', 'Procedente', 'desc', ''),
    ], journal)

    const summary = await executeSuspiciousResolution('sheet-1', {}, deps, vi.fn())
    expect(summary).toMatchObject({ appended: 0, skipped: 1, failed: 0 })
    expect(writes.handleSuspicious).not.toHaveBeenCalled()
    expect(deps.sheets.updateValues).toHaveBeenCalledWith('sheet-1', "'Jammers'!U2:U2", [['Success']])
  })

  it('linha com Message preenchida é bloqueada, preservada e não chama o SAC24', async () => {
    const writes = { handleSuspicious: vi.fn() }
    const deps = createDeps(writes, [
      [...suspiciousHeaders],
      suspectRow('e1', 'Procedente', 'desc', 'Erro anterior'),
    ])

    const summary = await executeSuspiciousResolution('sheet-1', {}, deps, vi.fn())
    expect(summary).toMatchObject({
      found: 1,
      valid: 0,
      skipped: 1,
      appended: 0,
      failed: 0,
      error: expect.stringContaining('limpe a mensagem'),
    })
    expect(writes.handleSuspicious).not.toHaveBeenCalled()
    expect(deps.sheets.updateValues).not.toHaveBeenCalled()
  })

  it('erro de timeout grava Checagem Manual na coluna Message', async () => {
    const timeoutErr = Object.assign(new Error('Timeout'), { kind: 'timeout' })
    const writes = { handleSuspicious: vi.fn().mockRejectedValue(timeoutErr) }
    const deps = createDeps(writes, [
      [...suspiciousHeaders],
      suspectRow('e1', 'Procedente', 'desc'),
    ])

    const summary = await executeSuspiciousResolution('sheet-1', {}, deps, vi.fn())
    expect(summary).toMatchObject({ failed: 1 })
    expect(deps.sheets.updateValues).toHaveBeenCalledWith('sheet-1', "'Jammers'!U2:U2", [['Checagem Manual']])
  })

  it('falha ao gravar na planilha interrompe execuções seguintes e preserva o journal', async () => {
    const writes = { handleSuspicious: vi.fn().mockResolvedValue(undefined) }
    const journal = createMemoryResolutionJournal()
    const deps = createDeps(writes, [
      [...suspiciousHeaders],
      suspectRow('e1', 'Procedente', 'desc 1'),
      suspectRow('e2', 'Procedente', 'desc 2'),
    ], journal)

    deps.sheets.updateValues.mockRejectedValueOnce(new Error('Sheets error'))

    await expect(executeSuspiciousResolution('sheet-1', {}, deps, vi.fn())).rejects.toThrow('Sheets error')
    expect(writes.handleSuspicious).toHaveBeenCalledTimes(1)
    expect(writes.handleSuspicious).toHaveBeenCalledWith('e1', 'SUBSTANTIATED', 'desc 1')
    const hash = 'SUBSTANTIATED|desc 1'
    expect(await journal.isDone(journalKey('sheet-1', 'Jammers', 'e1', 'handle'), hash)).toBe(true)
  })

  it('ignora linhas onde Procedência e Justificativa estão vazias sem gerar erro', async () => {
    const writes = { handleSuspicious: vi.fn().mockResolvedValue(undefined) }
    const deps = createDeps(writes, [
      [...suspiciousHeaders],
      suspectRow('e1', '', ''),
      suspectRow('e2', 'Procedente', 'desc 2'),
    ])
    expect(await executeSuspiciousResolution('sheet-1', {}, deps, vi.fn())).toMatchObject({
      found: 1, valid: 1, appended: 1, failed: 0,
    })
    expect(writes.handleSuspicious).toHaveBeenCalledOnce()
    expect(writes.handleSuspicious).toHaveBeenCalledWith('e2', 'SUBSTANTIATED', 'desc 2')
    expect(deps.sheets.updateValues).toHaveBeenCalledOnce()
    expect(deps.sheets.updateValues).toHaveBeenCalledWith('sheet-1', "'Jammers'!U3:U3", [['Success']])
  })

  it('não grava intervalos quando a aba contém somente o cabeçalho', async () => {
    const writes = { handleSuspicious: vi.fn() }
    const deps = createDeps(writes, [[...suspiciousHeaders]])

    expect(await executeSuspiciousResolution('sheet-1', {}, deps, vi.fn())).toEqual({
      found: 0, valid: 0, skipped: 0, appended: 0, failed: 0,
    })
    expect(deps.sheets.ensureWorksheet).toHaveBeenCalledWith('sheet-1', suspiciousWorksheetConfig)
    expect(deps.sheets.updateValues).not.toHaveBeenCalled()
    expect(writes.handleSuspicious).not.toHaveBeenCalled()
  })
})
