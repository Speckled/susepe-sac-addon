import type { SuspiciousHandleStatus } from '../types/sac'

export type SacResolutionErrorKind = 'session-expired' | 'network' | 'sac-error' | 'parse' | 'unauthorized'

export interface JustifyViolationsInput {
  violationIds: readonly string[]
  status: string
  description: string
  dateInit: string
  dateEnd: string
}

export interface NotifyViolationsInput {
  violationIds: readonly string[]
  description: string
  dateInit: string
  dateEnd: string
}

interface SacScriptResult {
  error?: { kind: SacResolutionErrorKind; message: string }
  payload?: unknown
}

export function createSacResolutionService() {
  async function handleSuspicious(eventId: string, status: SuspiciousHandleStatus, description: string): Promise<void> {
    await runSacWrite('saveStrangerThingHandle', {
      event_id: eventId,
      status,
      description,
    })
  }

  async function notifyViolations(input: NotifyViolationsInput): Promise<void> {
    await runSacWrite('sendNotification', {
      methods: '',
      destinations: '',
      description: input.description,
      date_init: input.dateInit,
      date_end: input.dateEnd,
      violations_ids: [...input.violationIds],
    })
  }

  async function justifyViolations(input: JustifyViolationsInput): Promise<void> {
    await runSacWrite('saveJustification', {
      violations_ids: [...input.violationIds],
      date_init: input.dateInit,
      date_end: input.dateEnd,
      status: input.status,
      description: input.description,
      files: {},
    })
  }

  return { handleSuspicious, notifyViolations, justifyViolations }
}

export type SacResolutionService = ReturnType<typeof createSacResolutionService>

async function runSacWrite(controller: string, body: Record<string, unknown>): Promise<void> {
  const tab = await findActiveSacTab()
  if (!tab?.id) throw sacResolutionError('unauthorized', 'Nenhuma guia ativa do SAC24 foi encontrada.')

  const encoded = encodeFormData({ controller, body, sessionType: 'mini' })
  const [frameResult] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    world: 'MAIN',
    func: performSacWriteRequest,
    args: [encoded],
  })

  parseScriptResult(frameResult?.result)
}

async function findActiveSacTab(): Promise<chrome.tabs.Tab | undefined> {
  const tabs = await chrome.tabs.query({ url: 'https://rs.sac24.com.br/*' })
  const matching = tabs.filter((tab) => tab.url && tab.url.startsWith('https://rs.sac24.com.br/'))
  if (matching.length === 0) return undefined
  const active = matching.find((tab) => tab.active)
  return active ?? matching.sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0))[0]
}

function parseScriptResult(result: unknown): void {
  if (!result || typeof result !== 'object') {
    throw sacResolutionError('network', 'A resposta do SAC24 não foi recebida.')
  }
  const scriptResult = result as SacScriptResult
  if (scriptResult.error) {
    throw sacResolutionError(scriptResult.error.kind, scriptResult.error.message)
  }
}

function sacResolutionError(kind: SacResolutionErrorKind, message: string): Error {
  const error = new Error(message) as Error & { kind: SacResolutionErrorKind }
  error.kind = kind
  return error
}

// Chrome serializes this function without its module scope, so it must be
// fully self-contained (all encoding is done before injection via encodeFormData).
function performSacWriteRequest(encodedBody: string) {
  return new Promise<unknown>((resolve) => {
    fetch('/ajax/createAjaxTask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: encodedBody,
      credentials: 'include',
    })
      .then(async (response) => {
        if (response.status === 401 || response.url.includes('/login') || response.redirected) {
          resolve({ error: { kind: 'session-expired', message: 'Sessão do SAC24 expirada.' } })
          return
        }
        if (!response.ok) {
          resolve({ error: { kind: 'network', message: `SAC24 respondeu com HTTP ${response.status}.` } })
          return
        }

        const text = await response.text()
        let parsed: { err?: unknown; ret?: { err?: unknown; data?: unknown } }
        try {
          parsed = JSON.parse(text)
        } catch {
          resolve({ error: { kind: 'parse', message: 'Não foi possível interpretar a resposta do SAC24.' } })
          return
        }

        const err = parsed.err ?? parsed.ret?.err
        if (err) {
          resolve({ error: { kind: 'sac-error', message: String(err) } })
          return
        }

        resolve({ payload: { data: parsed.ret?.data } })
      })
      .catch(() => {
        resolve({ error: { kind: 'network', message: 'Falha de rede ao consultar o SAC24.' } })
      })
  })
}

export function encodeFormData(obj: Record<string, unknown>): string {
  const params = new URLSearchParams()
  function add(key: string, value: unknown) {
    if (value === null || value === undefined) return
    if (Array.isArray(value)) {
      for (const item of value) {
        params.append(`${key}[]`, String(item))
      }
    } else if (typeof value === 'object') {
      for (const [subKey, subValue] of Object.entries(value as Record<string, unknown>)) {
        add(`${key}[${subKey}]`, subValue)
      }
    } else {
      params.append(key, String(value))
    }
  }
  for (const [key, value] of Object.entries(obj)) {
    add(key, value)
  }
  return params.toString()
}