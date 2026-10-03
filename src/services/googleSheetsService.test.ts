import { describe, expect, it, vi } from 'vitest'
import { createGoogleSheetsService } from './googleSheetsService'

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
      name: 'Violations',
      headers: ['ViolationId'],
      idColumnIndex: 0,
    })

    expect(ids).toEqual(new Set(['123', '456']))
    expect(client.request).toHaveBeenCalledWith(expect.stringContaining('majorDimension=COLUMNS'))
  })

  it('retorna conjunto vazio quando a coluna não possui dados', async () => {
    const client = fakeClient()
    client.request.mockResolvedValueOnce({ values: [] })
    const sheets = createGoogleSheetsService(client)

    const ids = await sheets.readIds('sheet-1', {
      name: 'Violations',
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
    await sheets.ensureWorksheet('sheet-1', { name: 'Violations', headers: ['ViolationId', 'Status'], idColumnIndex: 0 })

    const urls = client.request.mock.calls.map((call) => String(call[0]))
    expect(urls.some((url) => url.includes(':batchUpdate'))).toBe(true)
    expect(urls.some((url) => url.includes('/values/'))).toBe(true)
    expect(client.request).toHaveBeenCalledWith(
      'https://sheets.googleapis.com/v4/spreadsheets/sheet-1/values/Violations!A1%3AB1?valueInputOption=RAW',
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

    expect(await sheets.appendRows('sheet-1', 'Violations', [['123', 'Open']])).toBe(1)
    expect(client.request).toHaveBeenCalledWith(
      'https://sheets.googleapis.com/v4/spreadsheets/sheet-1/values/Violations:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('falha se o cabeçalho existente for diferente do esperado', async () => {
    const client = fakeClient()
    client.request
      .mockResolvedValueOnce({
        spreadsheetId: 'sheet-1',
        properties: { title: 'sac-addon-sheet' },
        sheets: [{ properties: { sheetId: 0, title: 'Violations', gridProperties: { rowCount: 1000, columnCount: 26 } } }],
      })
      .mockResolvedValueOnce({ values: [['ViolationId', 'Wrong']] })

    const sheets = createGoogleSheetsService(client)
    await expect(
      sheets.ensureWorksheet('sheet-1', { name: 'Violations', headers: ['ViolationId', 'Status'], idColumnIndex: 0 }),
    ).rejects.toThrow(/cabeçalho da aba/)
  })
})
