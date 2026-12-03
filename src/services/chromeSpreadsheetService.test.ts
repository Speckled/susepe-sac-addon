import { afterEach, describe, expect, it, vi } from 'vitest'
import { suspiciousHeaders, violationHeaders, monitoredHeaders } from '../types/addon'
import { createChromeSpreadsheetService } from './chromeSpreadsheetService'

type SheetState = { sheetId: number; title: string; headers?: string[]; rowCount?: number; columnCount?: number }
type AddSheetRequest = { addSheet?: { properties: { title: string } }; setDataValidation?: unknown }

function createFakeAuth() {
  return {
    signIn: vi.fn(),
    restoreSession: vi.fn(),
    getAccessToken: vi.fn().mockResolvedValue('token'),
    signOut: vi.fn(),
  }
}

function stubChromeStorage(id: string | null) {
  const stored = id ? { sacAddonSheetId: id } : {}
  const local = {
    get: vi.fn().mockResolvedValue(stored),
    set: vi.fn().mockResolvedValue(undefined),
    remove: vi.fn().mockResolvedValue(undefined),
  }
  vi.stubGlobal('chrome', { storage: { local } })
  return local
}

function metadataResponse(sheets: SheetState[]): object {
  return {
    spreadsheetId: 'spreadsheet-id',
    properties: { title: 'sac-addon-sheet' },
    sheets: sheets.map((sheet) => ({
      properties: {
        sheetId: sheet.sheetId,
        title: sheet.title,
        gridProperties: { rowCount: sheet.rowCount ?? 1000, columnCount: sheet.columnCount ?? 26 },
      },
    })),
  }
}

function createStatefulFetch(initial: SheetState[]) {
  let nextSheetId = Math.max(0, ...initial.map((sheet) => sheet.sheetId)) + 1
  const sheets = initial.map((sheet) => ({ ...sheet, headers: [...(sheet.headers ?? [])] }))
  const batchCalls: AddSheetRequest[][] = []
  const createBodies: Array<{ sheets: Array<{ properties: { title: string } }> }> = []
  const headerWrites: Array<{ title: string; headers: string[] }> = []
  const batchClears: string[][] = []

  const fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const urlString = String(url)

    if (urlString.includes('www.googleapis.com/drive/v3/files')) {
      return createResponse({ files: [] })
    }

    if (urlString.endsWith('/v4/spreadsheets') && init?.method === 'POST') {
      const body = JSON.parse(String(init.body)) as { sheets: Array<{ properties: { title: string } }> }
      createBodies.push(body)
      sheets.splice(0, sheets.length, ...body.sheets.map((sheet) => ({
        sheetId: nextSheetId++,
        title: sheet.properties.title,
        headers: [],
      })))
      return createResponse({ spreadsheetId: 'new-id', properties: { title: 'sac-addon-sheet' } })
    }

    if (urlString.includes(':batchClear')) {
      batchClears.push((JSON.parse(String(init?.body)) as { ranges: string[] }).ranges)
      return createResponse({})
    }

    if (urlString.includes(':batchUpdate')) {
      const body = JSON.parse(String(init?.body)) as { requests: AddSheetRequest[] }
      batchCalls.push(body.requests)
      for (const request of body.requests) {
        if (request.addSheet) {
          sheets.push({ sheetId: nextSheetId++, title: request.addSheet.properties.title, headers: [] })
        }
      }
      return createResponse({})
    }

    if (urlString.includes('/values/')) {
      const range = decodeURIComponent(urlString.split('/values/')[1].split('?')[0])
      const title = worksheetTitle(range)
      const sheet = sheets.find((candidate) => candidate.title === title)
      if (init?.method === 'PUT') {
        const body = JSON.parse(String(init.body)) as { values: string[][] }
        const headers = [...(body.values[0] ?? [])]
        if (sheet) sheet.headers = headers
        headerWrites.push({ title, headers })
        return createResponse({})
      }
      return createResponse(sheet?.headers?.length ? { values: [sheet.headers] } : { values: [] })
    }

    return createResponse(metadataResponse(sheets))
  })

  return {
    fetch,
    batchCalls,
    addSheetCalls: () =>
      batchCalls
        .map((requests) => requests.filter((r) => r.addSheet))
        .filter((requests) => requests.length > 0),
    dataValidationCalls: () =>
      batchCalls
        .map((requests) => requests.filter((r) => r.setDataValidation))
        .filter((requests) => requests.length > 0),
    createBodies,
    headerWrites,
    batchClears,
    getSheets: () => sheets.map((sheet) => ({ ...sheet, headers: [...(sheet.headers ?? [])] })),
  }
}

function worksheetTitle(range: string): string {
  const match = /^'((?:''|[^'])+)'/.exec(range)
  if (!match) throw new Error(`Unexpected unquoted worksheet range: ${range}`)
  return match[1].replace(/''/g, "'")
}

function createResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
}

function activeSheets(): SheetState[] {
  return [
    { sheetId: 0, title: 'Violações', headers: [...violationHeaders] },
    { sheetId: 1, title: 'Jammers', headers: [...suspiciousHeaders] },
    { sheetId: 2, title: 'Monitorados', headers: [...monitoredHeaders] },
  ]
}

const account = { status: 'ready' as const, profile: { name: 'T', email: 't@example.com' }, error: null }

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('chromeSpreadsheetService', () => {
  it('reutiliza as três abas ativas sem mutação estrutural', async () => {
    stubChromeStorage('spreadsheet-id')
    const mock = createStatefulFetch(activeSheets())
    vi.stubGlobal('fetch', mock.fetch)

    const state = await createChromeSpreadsheetService(createFakeAuth()).connect(account)

    expect(state).toMatchObject({ status: 'ready', id: 'spreadsheet-id' })
    expect(mock.fetch.mock.calls.filter(([url]) => String(url).includes('?fields=')).length).toBe(1)
    expect(mock.batchCalls).toHaveLength(0)
    expect(mock.headerWrites).toHaveLength(0)
  })

  it('cria somente Jammers quando Violações já existe', async () => {
    stubChromeStorage('spreadsheet-id')
    const mock = createStatefulFetch([
      { sheetId: 0, title: 'Violações', headers: [...violationHeaders] },
      { sheetId: 2, title: 'Monitorados', headers: [...monitoredHeaders] },
    ])
    vi.stubGlobal('fetch', mock.fetch)

    expect((await createChromeSpreadsheetService(createFakeAuth()).connect(account)).status).toBe('ready')
    expect(mock.addSheetCalls()).toEqual([[{ addSheet: { properties: expect.objectContaining({ title: 'Jammers' }) } }]])
    expect(mock.dataValidationCalls()).toHaveLength(1)
    expect(mock.headerWrites).toEqual([{ title: 'Jammers', headers: [...suspiciousHeaders] }])
  })

  it('cria somente Violações quando Jammers já existe', async () => {
    stubChromeStorage('spreadsheet-id')
    const mock = createStatefulFetch([
      { sheetId: 0, title: 'Jammers', headers: [...suspiciousHeaders] },
      { sheetId: 2, title: 'Monitorados', headers: [...monitoredHeaders] },
    ])
    vi.stubGlobal('fetch', mock.fetch)

    expect((await createChromeSpreadsheetService(createFakeAuth()).connect(account)).status).toBe('ready')
    expect(mock.addSheetCalls()).toEqual([[{ addSheet: { properties: expect.objectContaining({ title: 'Violações' }) } }]])
    expect(mock.dataValidationCalls()).toHaveLength(1)
    expect(mock.headerWrites).toEqual([{ title: 'Violações', headers: [...violationHeaders] }])
  })

  it('cria e inicializa as três abas ativas quando estão ausentes', async () => {
    stubChromeStorage('spreadsheet-id')
    const mock = createStatefulFetch([{ sheetId: 0, title: 'Personalizada', headers: ['Não tocar'] }])
    vi.stubGlobal('fetch', mock.fetch)

    expect((await createChromeSpreadsheetService(createFakeAuth()).connect(account)).status).toBe('ready')
    expect(mock.addSheetCalls().flat().map((request) => request.addSheet!.properties.title)).toEqual(['Violações', 'Jammers', 'Monitorados'])
    expect(mock.dataValidationCalls()).toHaveLength(2)
    expect(mock.headerWrites).toEqual([
      { title: 'Violações', headers: [...violationHeaders] },
      { title: 'Jammers', headers: [...suspiciousHeaders] },
      { title: 'Monitorados', headers: [...monitoredHeaders] },
    ])
    expect(mock.getSheets().find((sheet) => sheet.title === 'Personalizada')?.headers).toEqual(['Não tocar'])
  })

  it('ignora nomes antigos e abas não relacionadas sem alterá-los', async () => {
    stubChromeStorage('spreadsheet-id')
    const mock = createStatefulFetch([
      { sheetId: 0, title: 'Violations', headers: ['Legado'] },
      { sheetId: 1, title: 'SuspiciousEvents', headers: ['Legado'] },
      { sheetId: 2, title: 'Personalizada', headers: ['Não tocar'] },
      ...activeSheets().map((sheet, index) => ({ ...sheet, sheetId: index + 3 })),
    ])
    vi.stubGlobal('fetch', mock.fetch)

    expect((await createChromeSpreadsheetService(createFakeAuth()).connect(account)).status).toBe('ready')
    expect(mock.batchCalls).toHaveLength(0)
    expect(mock.getSheets().slice(0, 3)).toEqual([
      { sheetId: 0, title: 'Violations', headers: ['Legado'] },
      { sheetId: 1, title: 'SuspiciousEvents', headers: ['Legado'] },
      { sheetId: 2, title: 'Personalizada', headers: ['Não tocar'] },
    ])
  })

  it('é idempotente em conexões repetidas', async () => {
    stubChromeStorage('spreadsheet-id')
    const mock = createStatefulFetch([{ sheetId: 0, title: 'Personalizada' }])
    vi.stubGlobal('fetch', mock.fetch)
    const service = createChromeSpreadsheetService(createFakeAuth())

    expect((await service.connect(account)).status).toBe('ready')
    expect((await service.connect(account)).status).toBe('ready')
    expect(mock.addSheetCalls().flat()).toHaveLength(3)
    expect(mock.dataValidationCalls()).toHaveLength(2)
    expect(mock.headerWrites).toHaveLength(3)
  })

  it('reinicializa aba com cabeçalho incorreto e mantém conexão pronta', async () => {
    stubChromeStorage('spreadsheet-id')
    const mock = createStatefulFetch([
      { sheetId: 0, title: 'Violações', headers: ['Cabeçalho incorreto'] },
      { sheetId: 1, title: 'Jammers', headers: [...suspiciousHeaders] },
      { sheetId: 2, title: 'Monitorados', headers: [...monitoredHeaders] },
    ])
    vi.stubGlobal('fetch', mock.fetch)

    const state = await createChromeSpreadsheetService(createFakeAuth()).connect(account)

    expect(state.status).toBe('ready')
    expect(mock.batchClears).toHaveLength(1)
    expect(mock.batchClears[0]).toEqual(["'Violações'!A1:Z1000"])
    expect(mock.headerWrites).toEqual([{ title: 'Violações', headers: [...violationHeaders] }])
    expect(mock.dataValidationCalls()).toHaveLength(1)
  })

  it('cria arquivo com exatamente as abas ativas, inicializa cabeçalhos e armazena o id', async () => {
    const storage = stubChromeStorage(null)
    const mock = createStatefulFetch([])
    vi.stubGlobal('fetch', mock.fetch)

    const state = await createChromeSpreadsheetService(createFakeAuth()).connect(account)

    expect(state).toMatchObject({ status: 'ready', id: 'new-id' })
    expect(mock.createBodies).toHaveLength(1)
    expect(mock.createBodies[0].sheets.map((sheet) => sheet.properties.title)).toEqual(['Violações', 'Jammers', 'Monitorados'])
    expect(mock.getSheets().map((sheet) => sheet.title)).toEqual(['Violações', 'Jammers', 'Monitorados'])
    expect(mock.addSheetCalls()).toHaveLength(0)
    expect(mock.dataValidationCalls()).toHaveLength(2)
    expect(mock.headerWrites).toEqual([
      { title: 'Violações', headers: [...violationHeaders] },
      { title: 'Jammers', headers: [...suspiciousHeaders] },
      { title: 'Monitorados', headers: [...monitoredHeaders] },
    ])
    expect(storage.set).toHaveBeenCalledWith({ sacAddonSheetId: 'new-id' })
  })

  it('limpa somente as três abas ativas, sem tocar nas demais', async () => {
    stubChromeStorage('spreadsheet-id')
    const mock = createStatefulFetch([
      { sheetId: 0, title: 'Violations', headers: ['Legado'] },
      { sheetId: 1, title: 'Resolução', headers: ['Histórico'] },
      ...activeSheets().map((sheet, index) => ({ ...sheet, sheetId: index + 2 })),
    ])
    vi.stubGlobal('fetch', mock.fetch)

    await createChromeSpreadsheetService(createFakeAuth()).clear('spreadsheet-id')

    expect(mock.batchClears).toEqual([["'Violações'!A2:Z1000", "'Jammers'!A2:Z1000", "'Monitorados'!A2:Z1000"]])
    expect(mock.addSheetCalls()).toHaveLength(0)
    expect(mock.dataValidationCalls()).toHaveLength(1)
    expect(mock.createBodies).toHaveLength(0)
    expect(mock.getSheets().map((sheet) => sheet.title)).toEqual(['Violations', 'Resolução', 'Violações', 'Jammers', 'Monitorados'])
    expect(mock.getSheets().map((sheet) => sheet.sheetId)).toEqual([0, 1, 2, 3, 4])
  })

  it('preserva cabeçalhos e formatação ao limpar as linhas de dados', async () => {
    stubChromeStorage('spreadsheet-id')
    const mock = createStatefulFetch(activeSheets().map((sheet, index) => ({ ...sheet, sheetId: index })))
    vi.stubGlobal('fetch', mock.fetch)

    await createChromeSpreadsheetService(createFakeAuth()).clear('spreadsheet-id')

    expect(mock.batchClears[0]).toEqual(["'Violações'!A2:Z1000", "'Jammers'!A2:Z1000", "'Monitorados'!A2:Z1000"])
    expect(mock.headerWrites).toHaveLength(0)
  })

  it('cobre colunas além do esquema e além da letra Z', async () => {
    stubChromeStorage('spreadsheet-id')
    const mock = createStatefulFetch([
      { sheetId: 0, title: 'Violações', headers: [...violationHeaders], columnCount: 30 },
      { sheetId: 1, title: 'Jammers', headers: [...suspiciousHeaders], columnCount: 30 },
      { sheetId: 2, title: 'Monitorados', headers: [...monitoredHeaders], columnCount: 30 },
    ])
    vi.stubGlobal('fetch', mock.fetch)

    await createChromeSpreadsheetService(createFakeAuth()).clear('spreadsheet-id')

    expect(mock.batchClears).toEqual([["'Violações'!A2:AD1000", "'Jammers'!A2:AD1000", "'Monitorados'!A2:AD1000"]])
  })

  it('não executa limpeza quando falta uma das abas ativas', async () => {
    stubChromeStorage('spreadsheet-id')
    const mock = createStatefulFetch([{ sheetId: 0, title: 'Violações', headers: [...violationHeaders] }])
    vi.stubGlobal('fetch', mock.fetch)

    await expect(createChromeSpreadsheetService(createFakeAuth()).clear('spreadsheet-id')).rejects.toThrow(/"Jammers"/)
    expect(mock.batchClears).toHaveLength(0)
  })
})
