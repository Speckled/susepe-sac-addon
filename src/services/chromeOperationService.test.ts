import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createChromeOperationService } from './chromeOperationService'
import type { GoogleAuthService, OperationContext } from './contracts'
import type { ViolationFilters, SuspiciousFilters, OperationRequest, OperationSummary } from '../types/addon'
import { suspiciousWorksheetConfig, violationsWorksheetConfig } from '../constants/managedWorksheets'

const { extraction, sheets } = vi.hoisted(() => ({
  extraction: { extractViolations: vi.fn(), extractSuspicious: vi.fn(), extractMonitored: vi.fn() },
  sheets: { ensureWorksheet: vi.fn(), clearDataRows: vi.fn(), appendRows: vi.fn() },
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
  minDurationSeconds: null, maxDurationSeconds: null,
}
const suspiciousFilters: SuspiciousFilters = {
  startDate: filters.startDate, endDate: filters.endDate, regions: [], locationIds: [], categories: [], handledStatus: null,
}
const preparationMetadata = {
  spreadsheetId: 'sheet-1',
  properties: { title: 'sac-addon-sheet' },
  sheets: [],
}

function violations(count: number) {
  return {
    rows: Array.from({ length: count }, (_, i) => [String(i + 1), '123']),
    schema: ['id_violacao', 'id_monitorado'],
    dictionaries: { offenders: {}, locations: {}, violationTypes: {} },
  }
}

function suspicious(count: number) {
  return {
    events: Array.from({ length: count }, (_, i) => ({
      eventId: `event-${i + 1}`, offenderId: 123, category: 'jamming', score: '', details: '{}',
      initDate: '2026-09-25 10:00:00', endDate: '2026-09-25 11:00:00', locationId: 6,
      handleDate: null, handleDescription: '', handleStatus: '', userHandlerId: null,
    })),
    offenders: { '123': { name: 'Teste' } }, users: {}, locations: {},
  }
}

function run(
  operation: 'violations' | 'suspicious',
  operationFilters: ViolationFilters | SuspiciousFilters,
): Promise<OperationSummary> {
  const request = (operation === 'violations'
    ? { operation, filters: operationFilters as ViolationFilters }
    : { operation, filters: operationFilters as SuspiciousFilters }) as OperationRequest
  return createChromeOperationService(auth).execute(context, request, 'success', vi.fn())
}

describe('chromeOperationService', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    sheets.ensureWorksheet.mockResolvedValue({ sheetId: 1, reset: false, metadata: preparationMetadata })
    sheets.clearDataRows.mockResolvedValue(undefined)
    sheets.appendRows.mockImplementation(async (_id, _name, rows: string[][]) => rows.length)
  })

  it('preserva Monitorados quando a leitura do inventário falha', async () => {
    extraction.extractMonitored.mockRejectedValue(new Error('Inventário incompleto'))
    await expect(createChromeOperationService(auth).execute(context, { operation: 'monitored', filters: {} }, 'success', vi.fn())).rejects.toThrow('Inventário incompleto')
    expect(sheets.ensureWorksheet).not.toHaveBeenCalled()
    expect(sheets.clearDataRows).not.toHaveBeenCalled()
    expect(sheets.appendRows).not.toHaveBeenCalled()
  })

  it('grava Monitorados com o status do dispositivo após extrair os dados', async () => {
    extraction.extractMonitored.mockResolvedValue({
      data: {
        keysOrderDefinitionArray: ['offender_id', 'name', 'infopen_code', 'locationId', 'profileId', 'offender_is_victim', 'offender_device'],
        offendersInfo: [['1', 'Teste', '001', 7, 3, false, '00123']],
        locationsDictionary: { '7': { location_name: 'Local' } }, profilesDictionary: { '3': 'Perfil' },
      }, statuses: new Map([['00123', 'Ativo']]),
    })
    const summary = await createChromeOperationService(auth).execute(context, { operation: 'monitored', filters: {} }, 'success', vi.fn())
    expect(summary.appended).toBe(1)
    expect(sheets.appendRows).toHaveBeenCalledWith('sheet-1', 'Monitorados', [['1', 'Teste', '001', 'Local', 'Perfil', 'Não', '00123', 'Ativo']])
    expect(extraction.extractMonitored.mock.invocationCallOrder[0]).toBeLessThan(sheets.clearDataRows.mock.invocationCallOrder[0]!)
  })

  it('limpa somente a aba Violações antes de consultar o SAC24', async () => {
    extraction.extractViolations.mockResolvedValue(violations(3))

    await run('violations', filters)

    expect(sheets.ensureWorksheet).toHaveBeenCalledWith('sheet-1', violationsWorksheetConfig)
    expect(sheets.clearDataRows).toHaveBeenCalledTimes(1)
    expect(sheets.clearDataRows).toHaveBeenCalledWith('sheet-1', [violationsWorksheetConfig], preparationMetadata)
    expect(sheets.clearDataRows.mock.invocationCallOrder[0])
      .toBeLessThan(extraction.extractViolations.mock.invocationCallOrder[0])
    expect(sheets.clearDataRows.mock.invocationCallOrder[0])
      .toBeLessThan(sheets.appendRows.mock.invocationCallOrder[0])
    expect(sheets.appendRows.mock.calls.every((call) => call[1] === 'Violações')).toBe(true)
  })

  it('limpa somente a aba Jammers antes de consultar o SAC24', async () => {
    extraction.extractSuspicious.mockResolvedValue(suspicious(3))

    await run('suspicious', suspiciousFilters)

    expect(sheets.ensureWorksheet).toHaveBeenCalledWith('sheet-1', suspiciousWorksheetConfig)
    expect(sheets.clearDataRows).toHaveBeenCalledTimes(1)
    expect(sheets.clearDataRows).toHaveBeenCalledWith('sheet-1', [suspiciousWorksheetConfig], preparationMetadata)
    expect(sheets.clearDataRows.mock.invocationCallOrder[0])
      .toBeLessThan(extraction.extractSuspicious.mock.invocationCallOrder[0])
    expect(sheets.appendRows.mock.calls.every((call) => call[1] === 'Jammers')).toBe(true)
  })

  it('não chama clearDataRows adicionalmente quando ensureWorksheet já reinicializou a aba', async () => {
    sheets.ensureWorksheet.mockResolvedValue({ sheetId: 1, reset: true, metadata: preparationMetadata })
    extraction.extractViolations.mockResolvedValue(violations(1))

    await run('violations', filters)

    expect(sheets.ensureWorksheet).toHaveBeenCalledWith('sheet-1', violationsWorksheetConfig)
    expect(sheets.clearDataRows).not.toHaveBeenCalled()
    expect(sheets.appendRows).toHaveBeenCalledTimes(1)
  })

  it('substitui o conteúdo anterior em vez de comparar com os registros gravados', async () => {
    extraction.extractViolations.mockResolvedValue(violations(5))

    expect(await run('violations', filters)).toEqual({
      found: 5, valid: 5, skipped: 0, appended: 5, failed: 0,
    })
    expect(sheets.appendRows).toHaveBeenCalledTimes(1)

    sheets.appendRows.mockClear()
    expect(await run('violations', filters)).toEqual({
      found: 5, valid: 5, skipped: 0, appended: 5, failed: 0,
    })
    expect(sheets.appendRows).toHaveBeenCalledTimes(1)
  })

  it('mantém o agrupamento em lotes de 500 registros', async () => {
    extraction.extractViolations.mockResolvedValue(violations(1200))

    expect(await run('violations', filters)).toMatchObject({ appended: 1200, failed: 0 })
    expect(sheets.appendRows.mock.calls.map((call) => call[2].length)).toEqual([500, 500, 200])
  })

  it('não deixa dados antigos quando a extração retorna zero registros', async () => {
    extraction.extractViolations.mockResolvedValue(violations(0))

    expect(await run('violations', filters)).toEqual({
      found: 0, valid: 0, skipped: 0, appended: 0, failed: 0,
    })
    expect(sheets.clearDataRows).toHaveBeenCalledWith('sheet-1', [violationsWorksheetConfig], preparationMetadata)
    expect(sheets.appendRows).not.toHaveBeenCalled()
  })

  it('elimina IDs repetidos no próprio resultado', async () => {
    const result = violations(1)
    result.rows.push(result.rows[0])
    extraction.extractViolations.mockResolvedValue(result)

    expect(await run('violations', filters)).toEqual({
      found: 2, valid: 2, skipped: 1, appended: 1, failed: 0,
    })
    expect(sheets.appendRows).toHaveBeenCalledTimes(1)
  })

  it('interrompe lotes após falha e preserva a causa e o total já gravado', async () => {
    extraction.extractViolations.mockResolvedValue(violations(1500))
    sheets.appendRows.mockResolvedValueOnce(500).mockRejectedValueOnce(new Error('Quota exceeded'))

    const summary = await run('violations', filters)

    expect(summary).toMatchObject({ appended: 500, failed: 1000, error: expect.stringContaining('Quota exceeded') })
    expect(sheets.appendRows).toHaveBeenCalledTimes(2)
  })

  it('interrompe antes de consultar o SAC24 quando a limpeza falha', async () => {
    sheets.clearDataRows.mockRejectedValue(new Error('Permission denied'))

    await expect(run('violations', filters)).rejects.toThrow('Permission denied')
    expect(extraction.extractViolations).not.toHaveBeenCalled()
    expect(sheets.appendRows).not.toHaveBeenCalled()
  })

  it('não grava quando a consulta ao SAC24 falha depois da limpeza', async () => {
    extraction.extractViolations.mockRejectedValue(new Error('Sessão do SAC24 expirada.'))

    await expect(run('violations', filters)).rejects.toThrow('Sessão do SAC24 expirada.')
    expect(sheets.clearDataRows).toHaveBeenCalledWith('sheet-1', [violationsWorksheetConfig], preparationMetadata)
    expect(sheets.appendRows).not.toHaveBeenCalled()
  })

  it('envia regionsList com os valores de região codificados para o SAC24', async () => {
    extraction.extractViolations.mockResolvedValue(violations(1))

    await run('violations', { ...filters, regions: ['10ª Região', '8ª Região'] })

    expect(extraction.extractViolations.mock.calls[0][0]).toMatchObject({
      regionsList: ['10&#170; Regi&#227;o', '8&#170; Regi&#227;o'],
    })
    expect(extraction.extractViolations.mock.calls[0][0]).not.toHaveProperty('regions')
  })

  it('omite regionsList quando nenhuma região é selecionada', async () => {
    extraction.extractViolations.mockResolvedValue(violations(1))

    await run('violations', filters)

    expect(extraction.extractViolations.mock.calls[0][0]).not.toHaveProperty('regionsList')
  })

  it('envia pendingStatus no corpo da extração de violações', async () => {
    extraction.extractViolations.mockResolvedValue(violations(1))

    await run('violations', { ...filters, historyType: 'allViolations' })
    expect(extraction.extractViolations.mock.calls[0][0]).toMatchObject({
      pendingStatus: 'allViolations',
    })

    extraction.extractViolations.mockClear()
    await run('violations', { ...filters, historyType: 'justificationStatus|Procedente' })
    expect(extraction.extractViolations.mock.calls[0][0]).toMatchObject({
      pendingStatus: 'justificationStatus|Procedente',
      currentJustificationOnly: 'V',
    })
  })

  it.each([false, true, null])('extrai jammers com status %s e completa o estabelecimento pelo catálogo', async (handledStatus) => {
    extraction.extractSuspicious.mockResolvedValue(suspicious(1))

    const summary = await run('suspicious', {
      ...suspiciousFilters,
      regions: ['10ª Região'],
      locationIds: ['6'],
      categories: ['jamming'],
      handledStatus,
    })

    expect(summary).toEqual({ found: 1, valid: 1, skipped: 0, appended: 1, failed: 0 })
    const body = extraction.extractSuspicious.mock.calls[0][0]
    expect(body).toMatchObject({
      initDate: '2026-09-25 00:00:00', endDate: '2026-10-01 23:59:59',
      regions: ['10ª Região'], locationsIds: ['6'], categories: ['jamming'],
    })
    if (handledStatus === null) expect(body).not.toHaveProperty('strangerThingsHandledEvents')
    else expect(body.strangerThingsHandledEvents).toBe(handledStatus)
    const row = sheets.appendRows.mock.calls[0][2][0]
    expect(sheets.appendRows).toHaveBeenCalledWith('sheet-1', 'Jammers', expect.any(Array))
    expect(row[0]).toBe('event-1')
    expect(row[5]).toBe('10ª Região - IPME 10')
    expect(row[6]).toBe('10ª Região')
  })

  it('mantém regions sem codificação na extração de jammers', async () => {
    extraction.extractSuspicious.mockResolvedValue(suspicious(1))

    await run('suspicious', { ...suspiciousFilters, regions: ['10ª Região'] })

    const body = extraction.extractSuspicious.mock.calls[0][0]
    expect(body.regions).toEqual(['10ª Região'])
    expect(body).not.toHaveProperty('regionsList')
  })

  it('omite violationDurationParams quando ambas as durações são nulas', async () => {
    extraction.extractViolations.mockResolvedValue(violations(1))

    await run('violations', filters)

    expect(extraction.extractViolations.mock.calls[0][0]).not.toHaveProperty('violationDurationParams')
  })

  it('envia violationDurationParams com minSeconds e maxSeconds conforme selecionado', async () => {
    extraction.extractViolations.mockResolvedValue(violations(1))

    await run('violations', { ...filters, minDurationSeconds: 300, maxDurationSeconds: 1800 })
    expect(extraction.extractViolations.mock.calls[0][0]).toMatchObject({
      violationDurationParams: { minSeconds: 300, maxSeconds: 1800 },
    })

    extraction.extractViolations.mockClear()
    await run('violations', { ...filters, minDurationSeconds: 60, maxDurationSeconds: null })
    expect(extraction.extractViolations.mock.calls[0][0]).toMatchObject({
      violationDurationParams: { minSeconds: 60 },
    })
    expect(extraction.extractViolations.mock.calls[0][0].violationDurationParams).not.toHaveProperty('maxSeconds')

    extraction.extractViolations.mockClear()
    await run('violations', { ...filters, minDurationSeconds: null, maxDurationSeconds: 3600 })
    expect(extraction.extractViolations.mock.calls[0][0]).toMatchObject({
      violationDurationParams: { maxSeconds: 3600 },
    })
    expect(extraction.extractViolations.mock.calls[0][0].violationDurationParams).not.toHaveProperty('minSeconds')
  })

  it('rejeita duração mínima maior que a duração máxima', async () => {
    await expect(
      run('violations', { ...filters, minDurationSeconds: 1800, maxDurationSeconds: 300 }),
    ).rejects.toThrow('A duração mínima não pode ser maior que a duração máxima.')
    expect(extraction.extractViolations).not.toHaveBeenCalled()
  })
})
