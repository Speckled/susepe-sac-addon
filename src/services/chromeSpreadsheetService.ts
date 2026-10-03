import { createGoogleApiClient } from './googleApi'
import { createGoogleDriveService } from './googleDriveService'
import { createGoogleSheetsService, type SpreadsheetMetadata } from './googleSheetsService'
import type { GoogleAuthService, SpreadsheetService } from './contracts'
import type { AccountState, SpreadsheetState } from '../types/addon'
import {
  MANAGED_WORKSHEETS,
  violationsWorksheetConfig,
  suspiciousWorksheetConfig,
} from '../constants/managedWorksheets'

const SPREADSHEET_NAME = 'sac-addon-sheet'
const STORAGE_KEY = 'sacAddonSheetId'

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

  async function findOrCreateSpreadsheet(): Promise<{ id: string; metadata?: SpreadsheetMetadata; created: boolean }> {
    const storedId = await loadStoredId()
    if (storedId) {
      try {
        const metadata = await sheets.getMetadata(storedId)
        return { id: storedId, metadata, created: false }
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
      { title: violationsWorksheetConfig.name, columnCount: violationsWorksheetConfig.headers.length },
      { title: suspiciousWorksheetConfig.name, columnCount: suspiciousWorksheetConfig.headers.length },
    ])
    await storeId(created.spreadsheetId)
    return { id: created.spreadsheetId, created: true }
  }

  async function ensureActiveWorksheets(spreadsheetId: string, metadata?: SpreadsheetMetadata): Promise<void> {
    const currentMeta = metadata ?? (await sheets.getMetadata(spreadsheetId))
    for (const worksheet of MANAGED_WORKSHEETS) {
      await sheets.ensureWorksheet(spreadsheetId, worksheet, currentMeta)
    }
  }

  return {
    async connect(_account: Readonly<AccountState>): Promise<SpreadsheetState> {
      try {
        const { id, metadata } = await findOrCreateSpreadsheet()
        await ensureActiveWorksheets(id, metadata)
        return { status: 'ready', id, name: SPREADSHEET_NAME, error: null }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Não foi possível conectar a planilha.'
        return { status: 'error', id: null, name: SPREADSHEET_NAME, error: message }
      }
    },

    async clear(spreadsheetId: string): Promise<void> {
      await sheets.clearDataRows(spreadsheetId, MANAGED_WORKSHEETS)
    },
  }
}
