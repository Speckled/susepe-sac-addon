import { createGoogleApiClient } from './googleApi'
import { createGoogleDriveService } from './googleDriveService'
import { createGoogleSheetsService } from './googleSheetsService'
import type { GoogleAuthService, SpreadsheetService } from './contracts'
import type { AccountState, SpreadsheetState } from '../types/addon'
import { violationHeaders, suspiciousHeaders } from '../types/addon'

const SPREADSHEET_NAME = 'sac-addon-sheet'
const STORAGE_KEY = 'sacAddonSheetId'

const RESOLUTION_VIOLATIONS_SHEET = 'Violations Resolution'
const RESOLUTION_SUSPICIOUS_SHEET = 'SuspiciousEvents Resolution'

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

    const created = await drive.createSpreadsheet(SPREADSHEET_NAME)
    await storeId(created.id)
    return { id: created.id, created: true }
  }

  return {
    async connect(_account: Readonly<AccountState>): Promise<SpreadsheetState> {
      try {
        const { id, created } = await findOrCreateSpreadsheet()

        await sheets.ensureWorksheet(id, {
          name: 'Violations',
          headers: violationHeaders,
          idColumnIndex: 0,
        })
        await sheets.ensureWorksheet(id, {
          name: 'SuspiciousEvents',
          headers: suspiciousHeaders,
          idColumnIndex: 0,
        })
        await sheets.ensureWorksheet(id, {
          name: RESOLUTION_VIOLATIONS_SHEET,
          headers: violationHeaders,
          idColumnIndex: 0,
        })
        await sheets.ensureWorksheet(id, {
          name: RESOLUTION_SUSPICIOUS_SHEET,
          headers: suspiciousHeaders,
          idColumnIndex: 0,
        })

        if (created) {
          try {
            await sheets.getMetadata(id)
          } catch {
            // ignore
          }
        }

        return { status: 'ready', id, name: SPREADSHEET_NAME, error: null }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Não foi possível conectar a planilha.'
        return { status: 'error', id: null, name: SPREADSHEET_NAME, error: message }
      }
    },
  }
}
