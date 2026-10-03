import { createGoogleApiClient } from './googleApi'

const SHEETS_SPREADSHEETS_URL = 'https://sheets.googleapis.com/v4/spreadsheets'

export interface WorksheetValidation {
  columnHeader: string
  options: readonly string[]
}

export interface WorksheetConfig {
  name: string
  headers: readonly string[]
  validations?: readonly WorksheetValidation[]
}

export interface WorksheetPreparation {
  sheetId: number
  reset: boolean
  metadata: SpreadsheetMetadata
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

  async function writeHeader(spreadsheetId: string, config: WorksheetConfig): Promise<void> {
    const headerRange = a1Range(config.name, `A1:${columnLetter(config.headers.length - 1)}1`)
    await client.request(
      `${SHEETS_SPREADSHEETS_URL}/${spreadsheetId}/values/${encodeURIComponent(headerRange)}?valueInputOption=RAW`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: [config.headers], majorDimension: 'ROWS' }),
      },
    )
  }

  function buildValidationRequests(sheetId: number, config: WorksheetConfig): unknown[] {
    if (!config.validations || config.validations.length === 0) return []

    const validationRequests = []
    for (const validation of config.validations) {
      const columnIndex = config.headers.indexOf(validation.columnHeader)
      if (columnIndex === -1) {
        throw new Error(`A coluna de validação "${validation.columnHeader}" não existe na aba "${config.name}".`)
      }
      validationRequests.push({
        setDataValidation: {
          range: {
            sheetId,
            startRowIndex: 1,
            startColumnIndex: columnIndex,
            endColumnIndex: columnIndex + 1,
          },
          rule: {
            condition: {
              type: 'ONE_OF_LIST',
              values: validation.options.map((option) => ({ userEnteredValue: option })),
            },
            strict: false,
            showCustomUi: true,
          },
        },
      })
    }
    return validationRequests
  }

  async function applyValidations(spreadsheetId: string, sheetId: number, config: WorksheetConfig): Promise<void> {
    const requests = buildValidationRequests(sheetId, config)
    if (requests.length > 0) {
      await batchUpdate(spreadsheetId, requests)
    }
  }

  function buildGridResizeRequest(
    sheetId: number,
    grid: { rowCount: number; columnCount: number },
    minRowCount: number,
    minColumnCount: number,
  ): unknown | undefined {
    const rowCount = Math.max(grid.rowCount, minRowCount)
    const columnCount = Math.max(grid.columnCount, minColumnCount)
    const fields = []
    if (rowCount !== grid.rowCount) fields.push('gridProperties.rowCount')
    if (columnCount !== grid.columnCount) fields.push('gridProperties.columnCount')
    if (fields.length === 0) return undefined

    grid.rowCount = rowCount
    grid.columnCount = columnCount
    return {
      updateSheetProperties: {
        properties: { sheetId, gridProperties: { rowCount, columnCount } },
        fields: fields.join(','),
      },
    }
  }

  async function ensureWorksheet(
    spreadsheetId: string,
    config: WorksheetConfig,
    metadata?: SpreadsheetMetadata,
  ): Promise<WorksheetPreparation> {
    const meta = metadata ?? (await getMetadata(spreadsheetId))
    let existing = meta.sheets.find((sheet) => sheet.properties.title === config.name)
    let targetSheetId = existing?.properties.sheetId
    let wasCreated = false

    if (!existing) {
      const addSheetResponse = await client.request<{
        replies?: Array<{
          addSheet?: {
            properties: {
              sheetId: number
              title: string
              gridProperties?: { rowCount: number; columnCount: number }
            }
          }
        }>
      }>(`${SHEETS_SPREADSHEETS_URL}/${spreadsheetId}:batchUpdate`, {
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
      const props = addSheetResponse?.replies?.[0]?.addSheet?.properties
      if (props && typeof props.sheetId === 'number') {
        targetSheetId = props.sheetId
        existing = {
          properties: {
            sheetId: props.sheetId,
            title: config.name,
            gridProperties: props.gridProperties ?? { rowCount: 1000, columnCount: config.headers.length },
          },
        }
        meta.sheets.push(existing)
      } else {
        const freshMeta = await getMetadata(spreadsheetId)
        const found = freshMeta.sheets.find((s) => s.properties.title === config.name)
        if (!found) {
          throw new Error(`Falha ao criar a aba "${config.name}".`)
        }
        targetSheetId = found.properties.sheetId
        existing = found
        meta.sheets.push(existing)
      }
      wasCreated = true
    }

    if (targetSheetId === undefined) {
      throw new Error(`Não foi possível determinar o ID da aba "${config.name}".`)
    }

    const resizeRequest = buildGridResizeRequest(
      targetSheetId,
      existing.properties.gridProperties,
      config.validations?.length ? 2 : 1,
      config.headers.length,
    )
    if (resizeRequest) {
      await batchUpdate(spreadsheetId, [resizeRequest])
    }

    if (wasCreated) {
      await writeHeader(spreadsheetId, config)
      await applyValidations(spreadsheetId, targetSheetId, config)
      return { sheetId: targetSheetId, reset: true, metadata: meta }
    }

    const maxCol = Math.max(existing.properties.gridProperties.columnCount, config.headers.length)
    const inspectRange = a1Range(config.name, `A1:${columnLetter(maxCol - 1)}1`)
    const inspectResult = await client.request<{ values?: string[][] }>(
      `${SHEETS_SPREADSHEETS_URL}/${spreadsheetId}/values/${encodeURIComponent(inspectRange)}?majorDimension=ROWS`,
    )
    const row1 = (inspectResult.values?.[0] ?? []).map((value) => String(value ?? ''))

    let lastPopulated = row1.length - 1
    while (lastPopulated >= 0 && row1[lastPopulated].trim() === '') {
      lastPopulated--
    }
    const populatedHeaders = row1.slice(0, lastPopulated + 1)

    const isHeaderMatch =
      populatedHeaders.length === config.headers.length &&
      config.headers.every((h, i) => populatedHeaders[i] === h)

    if (isHeaderMatch) {
      return { sheetId: targetSheetId, reset: false, metadata: meta }
    }

    const clearRange = a1Range(
      config.name,
      `A1:${columnLetter(existing.properties.gridProperties.columnCount - 1)}${existing.properties.gridProperties.rowCount}`,
    )
    await client.request(`${SHEETS_SPREADSHEETS_URL}/${spreadsheetId}/values:batchClear`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ranges: [clearRange] }),
    })

    await writeHeader(spreadsheetId, config)
    await applyValidations(spreadsheetId, targetSheetId, config)
    return { sheetId: targetSheetId, reset: true, metadata: meta }
  }

  async function clearDataRows(
    spreadsheetId: string,
    configs: readonly WorksheetConfig[],
    metadata?: SpreadsheetMetadata,
  ): Promise<void> {
    const meta = metadata ?? (await getMetadata(spreadsheetId))
    const found = configs.map((c) => meta.sheets.find((sheet) => sheet.properties.title === c.name))
    const missing = configs.filter((_, i) => !found[i])
    if (missing.length > 0) {
      throw new Error(
        `A planilha não possui a${missing.length > 1 ? 's abas' : ' aba'} ${missing.map((c) => `"${c.name}"`).join(', ')}.`,
      )
    }

    const ranges = found.flatMap((sheet) => {
      if (!sheet || sheet.properties.gridProperties.rowCount <= 1) return []
      const { title, gridProperties } = sheet.properties
      return [a1Range(title, `A2:${columnLetter(gridProperties.columnCount - 1)}${gridProperties.rowCount}`)]
    })
    if (ranges.length > 0) {
      await client.request(`${SHEETS_SPREADSHEETS_URL}/${spreadsheetId}/values:batchClear`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ranges }),
      })
    }

    const preparationRequests: unknown[] = []
    for (let i = 0; i < configs.length; i++) {
      const config = configs[i]
      const sheet = found[i]
      if (sheet) {
        const resizeRequest = buildGridResizeRequest(
          sheet.properties.sheetId,
          sheet.properties.gridProperties,
          config.validations?.length ? 2 : 1,
          config.headers.length,
        )
        if (resizeRequest) preparationRequests.push(resizeRequest)
        preparationRequests.push(...buildValidationRequests(sheet.properties.sheetId, config))
      }
    }
    if (preparationRequests.length > 0) {
      await batchUpdate(spreadsheetId, preparationRequests)
    }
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

export function columnLetter(index: number): string {
  let result = ''
  let i = index
  while (i >= 0) {
    result = String.fromCharCode((i % 26) + 65) + result
    i = Math.floor(i / 26) - 1
  }
  return result
}
