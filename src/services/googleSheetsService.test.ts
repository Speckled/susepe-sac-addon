import { describe, expect, it, vi } from 'vitest'
import { a1Quote, a1Range, createGoogleSheetsService } from './googleSheetsService'

describe('a1Quote', () => {
  it('sempre envolve títulos em aspas simples', () => {
    expect(a1Quote('Violações')).toBe("'Violações'")
    expect(a1Quote('Jammers')).toBe("'Jammers'")
    expect(a1Quote('Jammers_2026')).toBe("'Jammers_2026'")
  })

  it('escapa apóstrofos internos duplicando-os', () => {
    expect(a1Quote("Dia'01")).toBe("'Dia''01'")
    expect(a1Quote('com espaço')).toBe("'com espaço'")
  })
})

describe('a1Range', () => {
  it('monta intervalo A1 com nome citado', () => {
    expect(a1Range('Violações', 'A1:B1')).toBe("'Violações'!A1:B1")
    expect(a1Range('Jammers', 'A:A')).toBe("'Jammers'!A:A")
  })
})

describe('googleSheetsService', () => {
  function fakeClient() {
    return {
      request: vi.fn().mockRejectedValue(new Error('Unexpected call')),
    }
  }

  it('lê IDs existentes ignorando o cabeçalho', async () => {
    const client = fakeClient()
    client.request.mockResolvedValueOnce({ values: [['id', '123', '456']] })
    const sheets = createGoogleSheetsService(client)

    const ids = await sheets.readIds('sheet-1', {
      name: 'Jammers',
      headers: ['ViolationId'],
      idColumnIndex: 0,
    })

    expect(ids).toEqual(new Set(['123', '456']))
    expect(client.request).toHaveBeenCalledWith(
      expect.stringContaining(encodeURIComponent("'Jammers'!A:A")),
    )
  })

  it('retorna conjunto vazio quando a coluna não possui dados', async () => {
    const client = fakeClient()
    client.request.mockResolvedValueOnce({ values: [] })
    const sheets = createGoogleSheetsService(client)

    const ids = await sheets.readIds('sheet-1', {
      name: 'Jammers',
      headers: ['ViolationId'],
      idColumnIndex: 0,
    })

    expect(ids).toEqual(new Set())
  })

  it('adiciona aba inexistente e grava cabeçalhos', async () => {
    const client = fakeClient()
    client.request
      .mockResolvedValueOnce({
        spreadsheetId: 'sheet-1',
        properties: { title: 'sac-addon-sheet' },
        sheets: [{ properties: { sheetId: 0, title: 'Sheet1', gridProperties: { rowCount: 1000, columnCount: 26 } } }],
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ values: [] })
      .mockResolvedValueOnce({})

    const sheets = createGoogleSheetsService(client)
    await sheets.ensureWorksheet('sheet-1', { name: 'Jammers', headers: ['ViolationId', 'Status'], idColumnIndex: 0 })

    const urls = client.request.mock.calls.map((call) => String(call[0]))
    expect(urls.some((url) => url.includes(':batchUpdate'))).toBe(true)
    expect(urls.some((url) => url.includes('/values/'))).toBe(true)
    expect(client.request).toHaveBeenCalledWith(
      `https://sheets.googleapis.com/v4/spreadsheets/sheet-1/values/${encodeURIComponent("'Jammers'!A1:B1")}?valueInputOption=RAW`,
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ values: [['ViolationId', 'Status']], majorDimension: 'ROWS' }),
      }),
    )
  })

  it('adiciona registros usando opções válidas da API de planilhas', async () => {
    const client = fakeClient()
    client.request.mockResolvedValueOnce({ updates: { updatedRows: 1 } })
    const sheets = createGoogleSheetsService(client)

    expect(await sheets.appendRows('sheet-1', 'Jammers', [['123', 'Open']])).toBe(1)
    expect(client.request).toHaveBeenCalledWith(
      `https://sheets.googleapis.com/v4/spreadsheets/sheet-1/values/${encodeURIComponent("'Jammers'")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('falha se o cabeçalho existente for diferente do esperado', async () => {
    const client = fakeClient()
    client.request
      .mockResolvedValueOnce({
        spreadsheetId: 'sheet-1',
        properties: { title: 'sac-addon-sheet' },
        sheets: [{ properties: { sheetId: 0, title: 'Jammers', gridProperties: { rowCount: 1000, columnCount: 26 } } }],
      })
      .mockResolvedValueOnce({ values: [['ViolationId', 'Wrong']] })

    const sheets = createGoogleSheetsService(client)
    await expect(
      sheets.ensureWorksheet('sheet-1', { name: 'Jammers', headers: ['ViolationId', 'Status'], idColumnIndex: 0 }),
    ).rejects.toThrow(/cabeçalho da aba/)
  })

  it('cita o título de aba com acentos nos intervalos de cabeçalho', async () => {
    const client = fakeClient()
    client.request
      .mockResolvedValueOnce({
        spreadsheetId: 'sheet-1',
        properties: { title: 'sac-addon-sheet' },
        sheets: [{ properties: { sheetId: 0, title: 'Violações', gridProperties: { rowCount: 1000, columnCount: 26 } } }],
      })
      .mockResolvedValueOnce({ values: [] })
      .mockResolvedValueOnce({})

    const sheets = createGoogleSheetsService(client)
    await sheets.ensureWorksheet('sheet-1', { name: 'Violações', headers: ['ViolationId', 'Status'], idColumnIndex: 0 })

    const urls = client.request.mock.calls.map((call) => String(call[0]))
    expect(urls.some((url) => url.includes(encodeURIComponent("'Violações'!A1:B1")))).toBe(true)
  })

  it('cita o título de aba com acentos no append e na leitura de ids', async () => {
    const client = fakeClient()
    client.request.mockResolvedValueOnce({ values: [['id', '123']] })
    const sheets = createGoogleSheetsService(client)
    await sheets.readIds('sheet-1', { name: 'Violações', headers: ['ViolationId'], idColumnIndex: 0 })
    expect(client.request).toHaveBeenCalledWith(
      expect.stringContaining(encodeURIComponent("'Violações'!A:A")),
    )

    client.request.mockReset()
    client.request.mockResolvedValueOnce({ updates: { updatedRows: 1 } })
    await sheets.appendRows('sheet-1', 'Violações', [['123']])
    expect(client.request).toHaveBeenCalledWith(
      expect.stringContaining(`${encodeURIComponent("'Violações'")}:append`),
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('cita o título na leitura de todas as linhas', async () => {
    const client = fakeClient()
    client.request.mockResolvedValueOnce({ values: [['EventId'], ['event-1']] })
    const sheets = createGoogleSheetsService(client)

    expect(await sheets.readRows('sheet-1', 'Jammers')).toEqual([['EventId'], ['event-1']])
    expect(client.request).toHaveBeenCalledWith(
      expect.stringContaining(`/values/${encodeURIComponent("'Jammers'")}?majorDimension=ROWS`),
    )
  })

  it('cria planilha pela Sheets API com abas explícitas', async () => {
    const client = fakeClient()
    client.request.mockResolvedValueOnce({ spreadsheetId: 'new-id', properties: { title: 'sac-addon-sheet' } })
    const sheets = createGoogleSheetsService(client)

    const result = await sheets.createSpreadsheet('sac-addon-sheet', [
      { title: 'Violações', columnCount: 3 },
      { title: 'Jammers', columnCount: 4 },
    ])

    expect(result).toEqual({ spreadsheetId: 'new-id', title: 'sac-addon-sheet' })
    const body = JSON.parse(client.request.mock.calls[0][1].body)
    expect(body.sheets).toHaveLength(2)
    expect(body.sheets.map((s: { properties: { title: string } }) => s.properties.title)).toEqual(['Violações', 'Jammers'])
  })
})
