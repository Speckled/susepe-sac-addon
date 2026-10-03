import { createGoogleApiClient } from './googleApi'

const SHEETS_SPREADSHEETS_URL = 'https://sheets.googleapis.com/v4/spreadsheets'

export interface WorksheetConfig {
  name: string
  headers: readonly string[]
  idColumnIndex: number
}

export interface SpreadsheetMetadata {
  spreadsheetId: string
  properties: { title: string }
  sheets: Array<{
    properties: {
      sheetId: number
      title: string
      gridProperties: { rowCount: number; columnCount: number }
    }
  }>
}

export interface NewSheetSpec {
  title: string
  columnCount: number
}

export function a1Quote(title: string): string {
  const escaped = title.replace(/'/g, "''")
  return `'${escaped}'`
}

export function a1Range(title: string, range: string): string {
  return `${a1Quote(title)}!${range}`
}

export function createGoogleSheetsService(client: { request: <T>(path: string, options?: RequestInit) => Promise<T> }) {
  async function getMetadata(spreadsheetId: string): Promise<SpreadsheetMetadata> {
    return client.request<SpreadsheetMetadata>(
      `${SHEETS_SPREADSHEETS_URL}/${spreadsheetId}?fields=${encodeURIComponent('properties(title),sheets(properties(sheetId,title,gridProperties))')}`,
    )
  }

  async function createSpreadsheet(title: string, sheets: NewSheetSpec[]): Promise<{ spreadsheetId: string; title: string }> {
    const result = await client.request<{ spreadsheetId: string; properties: { title: string } }>(
      SHEETS_SPREADSHEETS_URL,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          properties: { title },
          sheets: sheets.map((sheet) => ({
            properties: {
              title: sheet.title,
              gridProperties: { rowCount: 1000, columnCount: sheet.columnCount },
            },
          })),
        }),
      },
    )
    return { spreadsheetId: result.spreadsheetId, title: result.properties.title }
  }

  async function batchUpdate(spreadsheetId: string, requests: unknown[]): Promise<void> {
    await client.request(`${SHEETS_SPREADSHEETS_URL}/${spreadsheetId}:batchUpdate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests }),
    })
  }

  async function ensureWorksheet(spreadsheetId: string, config: WorksheetConfig): Promise<void> {
    const metadata = await getMetadata(spreadsheetId)
    const existing = metadata.sheets.find((sheet) => sheet.properties.title === config.name)

    if (!existing) {
      await client.request(`${SHEETS_SPREADSHEETS_URL}/${spreadsheetId}:batchUpdate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requests: [
            {
              addSheet: {
                properties: {
                  title: config.name,
                  gridProperties: { rowCount: 1000, columnCount: config.headers.length },
                },
              },
            },
          ],
        }),
      })
    }

    const headerRange = a1Range(config.name, `A1:${columnLetter(config.headers.length - 1)}1`)
    const headerResult = await client.request<{ values?: string[][] }>(
      `${SHEETS_SPREADSHEETS_URL}/${spreadsheetId}/values/${encodeURIComponent(headerRange)}?majorDimension=ROWS`,
    )

    const existingHeaders = headerResult.values?.[0] ?? []
    if (existingHeaders.length === 0) {
      await client.request(`${SHEETS_SPREADSHEETS_URL}/${spreadsheetId}/values/${encodeURIComponent(headerRange)}?valueInputOption=RAW`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: [config.headers as string[]], majorDimension: 'ROWS' }),
      })
      return
    }

    for (let i = 0; i < config.headers.length; i++) {
      if (existingHeaders[i] !== config.headers[i]) {
        throw new Error(
          `O cabeçalho da aba "${config.name}" está diferente do esperado. Ajuste manualmente ou use uma planilha nova.`,
        )
      }
    }
  }

  async function clearDataRows(spreadsheetId: string, worksheetNames: readonly string[]): Promise<void> {
    const metadata = await getMetadata(spreadsheetId)
    const found = worksheetNames.map((name) => metadata.sheets.find((sheet) => sheet.properties.title === name)?.properties)
    const missing = worksheetNames.filter((_, i) => !found[i])
    if (missing.length > 0) {
      throw new Error(
        `A planilha não possui a${missing.length > 1 ? 's abas' : ' aba'} ${missing.map((name) => `"${name}"`).join(', ')}.`,
      )
    }

    const ranges = found
      .filter((p) => p && p.gridProperties.rowCount > 1)
      .map((p) => a1Range(p!.title, `A2:${columnLetter(p!.gridProperties.columnCount - 1)}${p!.gridProperties.rowCount}`))
    if (ranges.length === 0) return

    await client.request(`${SHEETS_SPREADSHEETS_URL}/${spreadsheetId}/values:batchClear`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ranges }),
    })
  }

  async function readRows(spreadsheetId: string, worksheetName: string): Promise<string[][]> {
    const result = await client.request<{ values?: string[][] }>(
      `${SHEETS_SPREADSHEETS_URL}/${spreadsheetId}/values/${encodeURIComponent(a1Quote(worksheetName))}?majorDimension=ROWS`,
    )
    return result.values ?? []
  }

  async function updateValues(spreadsheetId: string, range: string, values: string[][]): Promise<void> {
    await client.request(`${SHEETS_SPREADSHEETS_URL}/${spreadsheetId}/values/${encodeURIComponent(range)}?valueInputOption=RAW`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ values, majorDimension: 'ROWS' }),
    })
  }

  async function appendRows(spreadsheetId: string, worksheetName: string, rows: string[][]): Promise<number> {
    if (rows.length === 0) return 0
    const result = await client.request<{ updates?: { updatedRows: number } }>(
      `${SHEETS_SPREADSHEETS_URL}/${spreadsheetId}/values/${encodeURIComponent(a1Quote(worksheetName))}:append?valueInputOption=RAW`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: rows, majorDimension: 'ROWS' }),
      },
    )
    return result.updates?.updatedRows ?? rows.length
  }

  return { getMetadata, createSpreadsheet, batchUpdate, ensureWorksheet, clearDataRows, readRows, updateValues, appendRows }
}

export type GoogleSheetsService = ReturnType<typeof createGoogleSheetsService>

function columnLetter(index: number): string {
  let result = ''
  let i = index
  while (i >= 0) {
    result = String.fromCharCode((i % 26) + 65) + result
    i = Math.floor(i / 26) - 1
  }
  return result
}
