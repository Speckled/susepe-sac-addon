import { describe, expect, it, vi } from 'vitest'
import type { ResolutionJournal } from './resolutionJournal'
import { executeSuspiciousResolution, executeViolationsResolution } from './resolutionService'
import { suspiciousHeaders, violationHeaders } from '../types/addon'
import { createMemoryResolutionJournal } from './resolutionJournal'

function blankViolationRow(): string[] {
  return Array.from({ length: violationHeaders.length }, () => '')
}

function violationRow(id: string, fields: { justification?: string; description?: string; initialDate?: string; endDate?: string }): string[] {
  const row = blankViolationRow()
  row[0] = id
  row[violationHeaders.indexOf('Justification')] = fields.justification ?? ''
  row[violationHeaders.indexOf('Description')] = fields.description ?? ''
  row[violationHeaders.indexOf('InitialDate')] = fields.initialDate ?? ''
  row[violationHeaders.indexOf('EndDate')] = fields.endDate ?? ''
  return row
}

function suspectRow(id: string, status = 'SUBSTANTIATED', description = 'x'): string[] {
  const row = Array.from({ length: suspiciousHeaders.length }, () => '')
  row[0] = id
  row[suspiciousHeaders.indexOf('HandleStatus')] = status
  row[suspiciousHeaders.indexOf('HandleDescription')] = description
  return row
}

function createDeps(writes: unknown, rows: string[][], journal?: ResolutionJournal) {
  const sheets = {
    ensureWorksheet: vi.fn().mockResolvedValue(undefined),
    readRows: vi.fn().mockResolvedValue(rows),
    updateValues: vi.fn().mockResolvedValue(undefined),
  }
  return { sheets, writes: writes as never, journal: journal ?? createMemoryResolutionJournal() }
}

describe('executeViolationsResolution', () => {
  it('justifica e notifica cada linha válida e grava a coluna de erros vazia', async () => {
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
    expect(deps.sheets.ensureWorksheet).toHaveBeenCalledWith('sheet-1', expect.objectContaining({ name: 'Violações' }))
    expect(deps.sheets.readRows).toHaveBeenCalledWith('sheet-1', 'Violações')
    expect(deps.sheets.updateValues).toHaveBeenCalledWith('sheet-1', "'Violações'!P2:P2", [['']])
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
    const second = createDeps(writes, rows, journal)
    expect(await executeViolationsResolution('sheet-1', { action: 'justifyAndNotify' }, second, vi.fn())).toMatchObject({
      found: 1, valid: 1, appended: 1, failed: 0,
    })
    expect(writes.justifyViolations).toHaveBeenCalledOnce()
    expect(writes.notifyViolations).toHaveBeenCalledTimes(2)
  })

  it('no modo notifyOnly dispensa a justificativa', async () => {
    const writes = { notifyViolations: vi.fn().mockResolvedValue(undefined) }
    const deps = createDeps(writes, [[...violationHeaders], violationRow('1', { description: 'apenas notificação' })])
    expect(await executeViolationsResolution('sheet-1', { action: 'notifyOnly' }, deps, vi.fn())).toMatchObject({
      found: 1, valid: 1, appended: 1, failed: 0,
    })
    expect(writes.notifyViolations).toHaveBeenCalledOnce()
  })

  it('marca execuções repetidas como concluídas pelo journal', async () => {
    const writes = {
      justifyViolations: vi.fn().mockResolvedValue(undefined),
      notifyViolations: vi.fn().mockResolvedValue(undefined),
    }
    const rows = [[...violationHeaders], violationRow('1', { justification: 'P', description: 'D' })]
    const journal = createMemoryResolutionJournal()
    expect(await executeViolationsResolution('sheet-1', { action: 'justifyAndNotify' }, createDeps(writes, rows, journal), vi.fn())).toMatchObject({ appended: 1, skipped: 0 })
    expect(await executeViolationsResolution('sheet-1', { action: 'justifyAndNotify' }, createDeps(writes, rows, journal), vi.fn())).toMatchObject({ appended: 0, skipped: 1 })
    expect(writes.justifyViolations).toHaveBeenCalledOnce()
  })
})

describe('executeSuspiciousResolution', () => {
  it('trata eventos válidos e ignora status desconhecidos', async () => {
    const writes = { handleSuspicious: vi.fn().mockResolvedValue(undefined) }
    const deps = createDeps(writes, [
      [...suspiciousHeaders],
      suspectRow('e1', 'SUBSTANTIATED', 'ok'),
      suspectRow('e2', 'DESCONHECIDO', 'nope'),
    ])
    expect(await executeSuspiciousResolution('sheet-1', {}, deps, vi.fn())).toMatchObject({
      found: 2, valid: 1, appended: 1, failed: 0,
    })
    expect(deps.sheets.ensureWorksheet).toHaveBeenCalledWith('sheet-1', expect.objectContaining({ name: 'Jammers' }))
    expect(deps.sheets.readRows).toHaveBeenCalledWith('sheet-1', 'Jammers')
    expect(writes.handleSuspicious).toHaveBeenCalledWith('e1', 'SUBSTANTIATED', 'ok')
  })

  it('não repete eventos já resolvidos', async () => {
    const writes = { handleSuspicious: vi.fn().mockResolvedValue(undefined) }
    const rows = [[...suspiciousHeaders], suspectRow('e1')]
    const journal = createMemoryResolutionJournal()
    expect(await executeSuspiciousResolution('sheet-1', {}, createDeps(writes, rows, journal), vi.fn())).toMatchObject({ appended: 1, skipped: 0 })
    expect(await executeSuspiciousResolution('sheet-1', {}, createDeps(writes, rows, journal), vi.fn())).toMatchObject({ appended: 0, skipped: 1 })
    expect(writes.handleSuspicious).toHaveBeenCalledOnce()
  })
})
