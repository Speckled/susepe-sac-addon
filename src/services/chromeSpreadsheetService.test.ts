import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { createChromeSpreadsheetService } from './chromeSpreadsheetService'

describe('chromeSpreadsheetService', () => {
  function createFakeAuth() {
    return {
      signIn: vi.fn(),
      restoreSession: vi.fn(),
      getAccessToken: vi.fn().mockResolvedValue('token'),
      signOut: vi.fn(),
    }
  }

  function createFetchMock() {
    return vi.fn().mockImplementation(async (url: string | URL | Request) => {
      const urlString = String(url)
      if (urlString.includes('/v4/spreadsheets/') && !urlString.includes('/values/')) {
        return new Response(
          JSON.stringify({
            spreadsheetId: 'stored-id',
            properties: { title: 'sac-addon-sheet' },
            sheets: [
              { properties: { sheetId: 0, title: 'Violations', gridProperties: { rowCount: 1000, columnCount: 26 } } },
              { properties: { sheetId: 1, title: 'SuspiciousEvents', gridProperties: { rowCount: 1000, columnCount: 18 } } },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (urlString.includes('/values/')) {
        return new Response(JSON.stringify({ values: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      return new Response('{}', { status: 200 })
    })
  }

  beforeEach(() => {
    vi.stubGlobal('fetch', createFetchMock())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reutiliza id armazenado quando a planilha ainda existe', async () => {
    const auth = createFakeAuth()
    const service = createChromeSpreadsheetService(auth)

    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn().mockResolvedValue({ sacAddonSheetId: 'stored-id' }),
          set: vi.fn().mockResolvedValue(undefined),
          remove: vi.fn().mockResolvedValue(undefined),
        },
      },
    })

    const state = await service.connect({
      status: 'ready',
      profile: { name: 'Teste', email: 'teste@example.com' },
      error: null,
    })

    expect(state.status).toBe('ready')
    expect(state.id).toBe('stored-id')
  })
})
