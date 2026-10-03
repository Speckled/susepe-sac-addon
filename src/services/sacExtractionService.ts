import type { SacExtractResult, SacExtractError, SacSuspiciousResponseData, SacViolationResponseData } from '../types/sac'

interface SacScriptResult {
  error?: { kind: SacExtractError['kind']; message: string }
  payload?: unknown
}

export function createSacExtractionService() {
  async function extractViolations(requestBody: Record<string, unknown>): Promise<SacExtractResult> {
    const result = await runSacRequest<SacViolationResponseData>('createFetchTask', requestBody)
    return {
      rows: result.data ?? [],
      schema: result.violationsKeysOrderDefinitionArray ?? [],
      dictionaries: result.dictionary ?? { locations: {}, offenders: {}, violationTypes: {} },
    }
  }

  async function extractSuspicious(requestBody: Record<string, unknown>) {
    const result = await runAjaxTask<SacSuspiciousResponseData>(requestBody)
    if (!Array.isArray(result.data?.strangerThings)) {
      throw sacError('parse', 'A resposta do SAC24 não contém a lista de situações suspeitas.')
    }
    return {
      events: result.data.strangerThings,
      offenders: result.data.offendersDictionary ?? {},
      users: result.data.usersDictionary ?? {},
      locations: result.data.locationsDictionary ?? {},
    }
  }

  return { extractViolations, extractSuspicious }
}

export type SacExtractionService = ReturnType<typeof createSacExtractionService>

async function runSacRequest<T extends SacViolationResponseData>(
  endpoint: 'createFetchTask',
  body: Record<string, unknown>,
): Promise<T> {
  const tab = await findActiveSacTab()
  if (!tab?.id) throw sacError('unauthorized', 'Nenhuma guia ativa do SAC24 foi encontrada.')

  const [frameResult] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    world: 'MAIN',
    func: performFetchRequest,
    args: [endpoint, body],
  })

  return parseScriptResult<T>(frameResult?.result)
}

async function runAjaxTask<T>(body: Record<string, unknown>): Promise<{ data: T }> {
  const tab = await findActiveSacTab()
  if (!tab?.id) throw sacError('unauthorized', 'Nenhuma guia ativa do SAC24 foi encontrada.')

  const [frameResult] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    world: 'MAIN',
    func: performAjaxRequest,
    args: [encodeFormData({ controller: 'getStrangerThingsEvents', body, sessionType: 'mini' })],
  })

  return parseScriptResult<{ data: T }>(frameResult?.result)
}

async function findActiveSacTab(): Promise<chrome.tabs.Tab | undefined> {
  const tabs = await chrome.tabs.query({ url: 'https://rs.sac24.com.br/*' })
  const matching = tabs.filter((tab) => tab.url && tab.url.startsWith('https://rs.sac24.com.br/'))
  if (matching.length === 0) return undefined
  const active = matching.find((tab) => tab.active)
  return active ?? matching.sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0))[0]
}

function parseScriptResult<T>(result: unknown): T {
  if (!result || typeof result !== 'object') {
    throw sacError('network', 'A resposta do SAC24 não foi recebida.')
  }

  const scriptResult = result as SacScriptResult
  if (scriptResult.error) {
    throw sacError(scriptResult.error.kind, scriptResult.error.message)
  }

  if (scriptResult.payload === undefined) {
    throw sacError('network', 'A resposta do SAC24 não foi recebida.')
  }

  return scriptResult.payload as T
}

function sacError(kind: SacExtractError['kind'], message: string): Error {
  const error = new Error(message) as Error & { kind: SacExtractError['kind'] }
  error.kind = kind
  return error
}

function performFetchRequest(endpoint: 'createFetchTask', body: Record<string, unknown>) {
  return new Promise<unknown>((resolve) => {
    const payload: Record<string, unknown> = {
      controller: 'getViolationsHistory',
      body,
      sessionType: 'mini',
      ignoreRedirectOnSessionError: null,
      executedWithFetch: true,
    }

    fetch('/ajax/' + endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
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

        const reader = response.body?.getReader()
        const decoder = new TextDecoder()
        let buffer = ''

        if (!reader) {
          resolve({ error: { kind: 'network', message: 'Corpo da resposta vazio.' } })
          return
        }

        const read = async (): Promise<void> => {
          const { done, value } = await reader.read()
          if (done) {
            try {
              const start = buffer.indexOf('{')
              const jsonText = start >= 0 ? buffer.slice(start) : buffer
              const parsed = JSON.parse(jsonText)
              if (parsed.err) {
                resolve({ error: { kind: 'session-expired', message: String(parsed.err) } })
              } else {
                resolve({ payload: parsed })
              }
            } catch {
              resolve({ error: { kind: 'parse', message: 'Não foi possível interpretar a resposta do SAC24.' } })
            }
            return
          }
          buffer += decoder.decode(value, { stream: true })
          return read()
        }

        return read()
      })
      .catch(() => {
        resolve({ error: { kind: 'network', message: 'Falha de rede ao consultar o SAC24.' } })
      })
  })
}

// Chrome serializes this function without its module scope. Prepare the form before injection.
function performAjaxRequest(encodedBody: string) {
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
          resolve({ error: { kind: 'session-expired', message: String(err) } })
          return
        }

        resolve({ payload: { data: parsed.ret?.data } })
      })
      .catch(() => {
        resolve({ error: { kind: 'network', message: 'Falha de rede ao consultar o SAC24.' } })
      })
  })
}

function encodeFormData(obj: Record<string, unknown>): string {
  const params = new URLSearchParams()
  function add(key: string, value: unknown) {
    if (value === null || value === undefined) return
    if (Array.isArray(value)) {
      for (const item of value) {
        params.append(`${key}[]`, String(item))
      }
    } else if (typeof value === 'object') {
      for (const [subKey, subValue] of Object.entries(value)) {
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
