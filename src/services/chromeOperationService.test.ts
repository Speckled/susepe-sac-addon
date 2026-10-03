import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createChromeOperationService } from './chromeOperationService'
import type { GoogleAuthService, OperationContext } from './contracts'
import type { ViolationFilters } from '../types/addon'

const { extraction, sheets } = vi.hoisted(() => ({
  extraction: { extractViolations: vi.fn(), extractSuspicious: vi.fn() },
  sheets: { ensureWorksheet: vi.fn(), readIds: vi.fn(), appendRows: vi.fn() },
}))
vi.mock('./sacExtractionService', () => ({ createSacExtractionService: () => extraction }))
vi.mock('./googleSheetsService', () => ({ createGoogleSheetsService: () => sheets }))

const auth: GoogleAuthService = {
  signIn: vi.fn(), restoreSession: vi.fn(), signOut: vi.fn(), getAccessToken: vi.fn(),
}
const context: OperationContext = {
  account: { status: 'ready', profile: { name: 'Teste', email: 'test@example.com' }, error: null },
  spreadsheet: { status: 'ready', id: 'sheet-1', name: 'sac-addon-sheet', error: null },
}
const filters: ViolationFilters = {
  startDate: '2026-09-25', endDate: '2026-10-01', regions: [], locationIds: [], violationTypes: [], historyType: 'allViolations',
}

function violations(count: number) {
  return {
    rows: Array.from({ length: count }, (_, i) => [String(i + 1), '123']),
    schema: ['id_violacao', 'id_monitorado'],
    dictionaries: { offenders: {}, locations: {}, violationTypes: {} },
  }
}

describe('chromeOperationService', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    sheets.ensureWorksheet.mockResolvedValue(undefined)
    sheets.readIds.mockResolvedValue(new Set())
    sheets.appendRows.mockImplementation(async (_id, _name, rows: string[][]) => rows.length)
  })

  it('retoma os 14.096 registros pendentes e não duplica os 36.000 já gravados', async () => {
    extraction.extractViolations.mockResolvedValue(violations(50096))
    const stored = new Set(Array.from({ length: 36000 }, (_, i) => String(i + 1)))
    sheets.readIds.mockImplementation(async () => new Set(stored))
    sheets.appendRows.mockImplementation(async (_id, _name, rows: string[][]) => {
      for (const row of rows) stored.add(row[0])
      return rows.length
    })
    const service = createChromeOperationService(auth)
    const progress = vi.fn()
    expect(await service.execute(context, { operation: 'violations', filters }, 'success', progress)).toEqual({
      found: 50096, valid: 50096, skipped: 36000, appended: 14096, failed: 0,
    })
    expect(sheets.appendRows).toHaveBeenCalledTimes(29)
    expect(sheets.ensureWorksheet).toHaveBeenCalledWith('sheet-1', expect.objectContaining({ name: 'Violações' }))
    expect(sheets.readIds).toHaveBeenCalledWith('sheet-1', expect.objectContaining({ name: 'Violações' }))
    expect(sheets.appendRows.mock.calls.every((call) => call[1] === 'Violações')).toBe(true)
    expect(stored.size).toBe(50096)

    sheets.appendRows.mockClear()
    expect(await service.execute(context, { operation: 'violations', filters }, 'success', progress)).toEqual({
      found: 50096, valid: 50096, skipped: 50096, appended: 0, failed: 0,
    })
    expect(sheets.appendRows).not.toHaveBeenCalled()
  })

  it('interrompe lotes após falha e preserva a causa e o total já gravado', async () => {
    extraction.extractViolations.mockResolvedValue(violations(1500))
    sheets.appendRows.mockResolvedValueOnce(500).mockRejectedValueOnce(new Error('Quota exceeded'))
    const summary = await createChromeOperationService(auth).execute(context, { operation: 'violations', filters }, 'success', vi.fn())
    expect(summary).toMatchObject({ appended: 500, failed: 1000, error: expect.stringContaining('Quota exceeded') })
    expect(sheets.appendRows).toHaveBeenCalledTimes(2)
  })

  it('elimina IDs repetidos no próprio resultado', async () => {
    const result = violations(1)
    result.rows.push(result.rows[0])
    extraction.extractViolations.mockResolvedValue(result)
    expect(await createChromeOperationService(auth).execute(context, { operation: 'violations', filters }, 'success', vi.fn())).toEqual({
      found: 2, valid: 2, skipped: 1, appended: 1, failed: 0,
    })
  })

  it.each([false, true, null])('extrai jammers com status %s e completa o estabelecimento pelo catálogo', async (handledStatus) => {
    extraction.extractSuspicious.mockResolvedValue({
      events: [{
        eventId: 'event-1', offenderId: 123, category: 'jamming', score: '', details: '{}',
        initDate: '2026-09-25 10:00:00', endDate: '2026-09-25 11:00:00', locationId: 6,
        handleDate: null, handleDescription: '', handleStatus: '', userHandlerId: null,
      }],
      offenders: { '123': { name: 'Teste' } }, users: {}, locations: {},
    })
    const summary = await createChromeOperationService(auth).execute(context, {
      operation: 'suspicious',
      filters: { startDate: filters.startDate, endDate: filters.endDate, regions: ['10ª Região'], locationIds: ['6'], categories: ['jamming'], handledStatus },
    }, 'success', vi.fn())
    expect(summary).toEqual({ found: 1, valid: 1, skipped: 0, appended: 1, failed: 0 })
    const body = extraction.extractSuspicious.mock.calls[0][0]
    expect(body).toMatchObject({
      initDate: '2026-09-25 00:00:00', endDate: '2026-10-01 23:59:59',
      regions: ['10ª Região'], locationsIds: ['6'], categories: ['jamming'],
    })
    if (handledStatus === null) expect(body).not.toHaveProperty('strangerThingsHandledEvents')
    else expect(body.strangerThingsHandledEvents).toBe(handledStatus)
    const row = sheets.appendRows.mock.calls[0][2][0]
    expect(sheets.ensureWorksheet).toHaveBeenCalledWith('sheet-1', expect.objectContaining({ name: 'Jammers' }))
    expect(sheets.readIds).toHaveBeenCalledWith('sheet-1', expect.objectContaining({ name: 'Jammers' }))
    expect(sheets.appendRows).toHaveBeenCalledWith('sheet-1', 'Jammers', expect.any(Array))
    expect(row[0]).toBe('event-1')
    expect(row[5]).toBe('10ª Região - IPME 10')
    expect(row[6]).toBe('10ª Região')
  })
})
