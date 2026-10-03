import { createGoogleApiClient } from './googleApi'
import { createGoogleDriveService } from './googleDriveService'
import { createGoogleSheetsService } from './googleSheetsService'
import type { GoogleAuthService, SpreadsheetService } from './contracts'
import type { AccountState, SpreadsheetState } from '../types/addon'
import {
  activeViolationsSheetName,
  activeSuspiciousSheetName,
  suspiciousHeaders,
  violationHeaders,
} from '../types/addon'

const SPREADSHEET_NAME = 'sac-addon-sheet'
const STORAGE_KEY = 'sacAddonSheetId'

interface ActiveWorksheet {
  name: string
  headers: readonly string[]
}

const ACTIVE_WORKSHEETS: readonly ActiveWorksheet[] = [
  { name: activeViolationsSheetName, headers: violationHeaders },
  { name: activeSuspiciousSheetName, headers: suspiciousHeaders },
]

export function createChromeSpreadsheetService(auth: GoogleAuthService): SpreadsheetService {
  async function getToken() {
    return auth.getAccessToken({ interactive: false })
  }

  const api = createGoogleApiClient(getToken)
  const drive = createGoogleDriveService(api)
  const sheets = createGoogleSheetsService(api)

  async function loadStoredId(): Promise<string | null> {
    try {
      const result = await chrome.storage.local.get(STORAGE_KEY)
      const id = result[STORAGE_KEY]
      return typeof id === 'string' ? id : null
    } catch {
      return null
    }
  }

  async function storeId(id: string | null): Promise<void> {
    try {
      if (id) {
        await chrome.storage.local.set({ [STORAGE_KEY]: id })
      } else {
        await chrome.storage.local.remove(STORAGE_KEY)
      }
    } catch {
      // Storage failure should not block operation.
    }
  }

  async function findOrCreateSpreadsheet(): Promise<{ id: string; created: boolean }> {
    const storedId = await loadStoredId()
    if (storedId) {
      try {
        await sheets.getMetadata(storedId)
        return { id: storedId, created: false }
      } catch {
        // Stored id is no longer valid; fall through to search/create.
      }
    }

    const matches = await drive.searchFiles({ name: SPREADSHEET_NAME })
    if (matches.length > 0) {
      const selected = matches[0]
      await storeId(selected.id)
      return { id: selected.id, created: false }
    }

    const created = await sheets.createSpreadsheet(SPREADSHEET_NAME, [
      { title: activeViolationsSheetName, columnCount: violationHeaders.length },
      { title: activeSuspiciousSheetName, columnCount: suspiciousHeaders.length },
    ])
    await storeId(created.spreadsheetId)
    return { id: created.spreadsheetId, created: true }
  }

  async function ensureActiveWorksheets(spreadsheetId: string): Promise<void> {
    const metadata = await sheets.getMetadata(spreadsheetId)
    const titles = new Set(metadata.sheets.map((sheet) => sheet.properties.title))
    const additions = ACTIVE_WORKSHEETS.filter((worksheet) => !titles.has(worksheet.name))

    if (additions.length > 0) {
      await sheets.batchUpdate(spreadsheetId, [
        ...additions.map((worksheet) => ({
          addSheet: {
            properties: {
              title: worksheet.name,
              gridProperties: { rowCount: 1000, columnCount: worksheet.headers.length },
            },
          },
        })),
      ])
    }

    for (const worksheet of ACTIVE_WORKSHEETS) {
      await sheets.ensureWorksheet(spreadsheetId, {
        name: worksheet.name,
        headers: worksheet.headers,
        idColumnIndex: 0,
      })
    }
  }

  return {
    async connect(_account: Readonly<AccountState>): Promise<SpreadsheetState> {
      try {
        const { id } = await findOrCreateSpreadsheet()
        await ensureActiveWorksheets(id)
        return { status: 'ready', id, name: SPREADSHEET_NAME, error: null }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Não foi possível conectar a planilha.'
        return { status: 'error', id: null, name: SPREADSHEET_NAME, error: message }
      }
    },

    async clear(spreadsheetId: string): Promise<void> {
      await sheets.clearDataRows(spreadsheetId, ACTIVE_WORKSHEETS.map((worksheet) => worksheet.name))
    },
  }
}
