import type { GoogleAuthService, SacSessionService } from './contracts'
import type { SacSessionState } from '../types/addon'

const SAC_ORIGIN = 'https://rs.sac24.com.br'
const SAC_URL_PATTERN = /^https:\/\/rs\.sac24\.com\.br\//

export function createChromeSacSessionService(auth: GoogleAuthService): SacSessionService {
  return {
    async check(): Promise<SacSessionState> {
      const tab = await findActiveSacTab()
      if (!tab?.id || !tab.url) {
        return { status: 'unauthenticated', tabTitle: null, checkedAt: formatTime() }
      }

      try {
        const isAuthenticated = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          world: 'MAIN',
          func: probeSacSession,
        })

        if (isAuthenticated?.[0]?.result === true) {
          return { status: 'authenticated', tabTitle: tab.title ?? 'SAC24', checkedAt: formatTime() }
        }
        return { status: 'unauthenticated', tabTitle: tab.title ?? 'SAC24', checkedAt: formatTime() }
      } catch (error) {
        return {
          status: 'unauthenticated',
          tabTitle: tab.title ?? 'SAC24',
          checkedAt: formatTime(),
        }
      }
    },
  }
}

async function findActiveSacTab(): Promise<chrome.tabs.Tab | undefined> {
  const tabs = await chrome.tabs.query({ url: `${SAC_ORIGIN}/*` })
  const matching = tabs.filter((tab) => tab.url && SAC_URL_PATTERN.test(tab.url))
  if (matching.length === 0) return undefined

  const active = matching.find((tab) => tab.active)
  return active ?? matching.sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0))[0]
}

function probeSacSession(): boolean {
  try {
    const doc = document as unknown as Record<string, unknown>
    if (typeof document === 'undefined' || !('pageSettings' in doc) || doc.pageSettings == null) {
      return false
    }
    const settings = doc.pageSettings as Record<string, unknown>
    return Boolean(
      settings.sacUserId != null ||
      settings.sacUserName != null ||
      settings.sacUserLogin != null ||
      settings.institutionId != null,
    )
  } catch {
    return false
  }
}

function formatTime(): string {
  return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date())
}
