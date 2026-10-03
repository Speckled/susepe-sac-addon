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

  function metadata(sheets: Array<{ title: string; rowCount?: number; columnCount?: number }>) {
    return {
      spreadsheetId: 'sheet-1',
      properties: { title: 'sac-addon-sheet' },
      sheets: sheets.map((sheet, index) => ({
        properties: {
          sheetId: index,
          title: sheet.title,
          gridProperties: { rowCount: sheet.rowCount ?? 1000, columnCount: sheet.columnCount ?? 26 },
        },
      })),
    }
  }

  function batchClearCalls(client: { request: ReturnType<typeof vi.fn> }) {
    return client.request.mock.calls.filter(([path]) => String(path).includes(':batchClear'))
  }

  function clientWith(sheets: Array<{ title: string; rowCount?: number; columnCount?: number }>) {
    const client = fakeClient()
    client.request.mockResolvedValueOnce(metadata(sheets)).mockResolvedValue({})
    return client
  }

  it('limpa as linhas de dados das abas solicitadas preservando o cabeçalho', async () => {
    const client = clientWith([{ title: 'Violações' }, { title: 'Jammers' }])
    const sheets = createGoogleSheetsService(client)

    await sheets.clearDataRows('sheet-1', ['Violações', 'Jammers'])

    const calls = batchClearCalls(client)
    expect(calls).toHaveLength(1)
    expect(calls[0][0]).toBe('https://sheets.googleapis.com/v4/spreadsheets/sheet-1/values:batchClear')
    expect(JSON.parse(calls[0][1].body)).toEqual({
      ranges: ["'Violações'!A2:Z1000", "'Jammers'!A2:Z1000"],
    })
  })

  it('usa limpeza somente de valores sem alterar estrutura ou formatação', async () => {
    const client = clientWith([{ title: 'Violações' }])
    const sheets = createGoogleSheetsService(client)

    await sheets.clearDataRows('sheet-1', ['Violações'])

    const urls = client.request.mock.calls.map(([path]) => String(path))
    expect(urls.some((url) => url.includes(':batchUpdate'))).toBe(false)
    expect(urls).toEqual([
      expect.stringContaining('/v4/spreadsheets/sheet-1?fields='),
      'https://sheets.googleapis.com/v4/spreadsheets/sheet-1/values:batchClear',
    ])
    expect(batchClearCalls(client)[0][1]).toMatchObject({ method: 'POST' })
  })

  it('cobre todas as colunas da grade, inclusive além da letra Z', async () => {
    const client = clientWith([{ title: 'Violações', columnCount: 30, rowCount: 12 }])
    const sheets = createGoogleSheetsService(client)

    await sheets.clearDataRows('sheet-1', ['Violações'])

    expect(JSON.parse(batchClearCalls(client)[0][1].body)).toEqual({ ranges: ["'Violações'!A2:AD12"] })
  })

  it('limpa somente a aba solicitada e ignora as demais abas da planilha', async () => {
    const client = clientWith([
      { title: 'Violações' }, { title: 'Jammers' }, { title: 'Resolução' }, { title: 'Pessoal' },
    ])
    const sheets = createGoogleSheetsService(client)

    await sheets.clearDataRows('sheet-1', ['Jammers'])

    expect(JSON.parse(batchClearCalls(client)[0][1].body)).toEqual({ ranges: ["'Jammers'!A2:Z1000"] })
  })

  it('relata as abas ausentes antes de limpar qualquer conteúdo', async () => {
    const client = clientWith([{ title: 'Violações' }])
    const sheets = createGoogleSheetsService(client)

    await expect(sheets.clearDataRows('sheet-1', ['Violações', 'Jammers'])).rejects.toThrow(/"Jammers"/)
    expect(batchClearCalls(client)).toHaveLength(0)
  })

  it('ignora grades que contêm apenas o cabeçalho', async () => {
    const client = clientWith([{ title: 'Violações', rowCount: 1 }])
    const sheets = createGoogleSheetsService(client)

    await sheets.clearDataRows('sheet-1', ['Violações'])

    expect(batchClearCalls(client)).toHaveLength(0)
  })

  it('propaga erros da API de planilhas', async () => {
    const client = fakeClient()
    client.request
      .mockResolvedValueOnce(metadata([{ title: 'Violações' }]))
      .mockRejectedValueOnce(new Error('Permission denied'))
    const sheets = createGoogleSheetsService(client)

    await expect(sheets.clearDataRows('sheet-1', ['Violações'])).rejects.toThrow('Permission denied')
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
      `https://sheets.googleapis.com/v4/spreadsheets/sheet-1/values/${encodeURIComponent("'Jammers'")}:append?valueInputOption=RAW`,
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

  it('cita o título de aba com acentos no append', async () => {
    const client = fakeClient()
    client.request.mockResolvedValueOnce({ updates: { updatedRows: 1 } })
    const sheets = createGoogleSheetsService(client)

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
