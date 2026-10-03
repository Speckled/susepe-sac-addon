import type { AddonServices } from './contracts'
import { ChromeGoogleAuthService } from './chromeGoogleAuthService'
import { createChromeOperationService } from './chromeOperationService'
import { createChromeSacSessionService } from './chromeSacSessionService'
import { createChromeSpreadsheetService } from './chromeSpreadsheetService'
import { createMockServices } from './mockServices'

export type AuthMode = 'chrome' | 'mock'

export interface RuntimeServices {
  services: AddonServices
  authMode: AuthMode
}

export function isChromeExtensionRuntime() {
  return typeof chrome !== 'undefined' && Boolean(chrome.runtime?.id) && Boolean(chrome.identity)
}

export function createRuntimeServices(): RuntimeServices {
  if (!isChromeExtensionRuntime()) {
    return { services: createMockServices(), authMode: 'mock' }
  }

  const auth = new ChromeGoogleAuthService()
  const services: AddonServices = {
    auth,
    session: createChromeSacSessionService(auth),
    spreadsheet: createChromeSpreadsheetService(auth),
    operation: createChromeOperationService(auth),
  }

  return { services, authMode: 'chrome' }
}
