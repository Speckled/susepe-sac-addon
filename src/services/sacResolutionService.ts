import type { SuspiciousHandleStatus } from '../types/sac'

export type SacResolutionErrorKind = 'session-expired' | 'network' | 'sac-error' | 'parse' | 'unauthorized' | 'timeout'

export interface JustifyViolationsInput {
  violationIds: readonly string[]
  /** One offender ID per violation, in the same order (SAC24 requires `offenders_ids` since 2026-11). */
  offenderIds: readonly string[]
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
    await runSacWrite(
      'saveStrangerThingHandle',
      {
        eventId,
        status,
        description,
      },
      'https://rs.sac24.com.br/strangerThings',
    )
  }

  async function notifyViolations(input: NotifyViolationsInput): Promise<void> {
    await runSacWrite(
      'sendNotification',
      {
        methods: '',
        destinations: '',
        description: input.description,
        date_init: input.dateInit,
        date_end: input.dateEnd,
        violations_ids: [...input.violationIds],
      },
      'https://rs.sac24.com.br/pendingViolations/institution/2',
    )
  }

  async function justifyViolations(input: JustifyViolationsInput): Promise<void> {
    await runSacWrite(
      'saveJustification',
      {
        violations_ids: [...input.violationIds],
        date_init: input.dateInit,
        date_end: input.dateEnd,
        status: input.status,
        description: input.description,
        files: {},
        offenders_ids: [...input.offenderIds],
      },
      'https://rs.sac24.com.br/pendingViolations/institution/2',
    )
  }

  return { handleSuspicious, notifyViolations, justifyViolations }
}

export type SacResolutionService = ReturnType<typeof createSacResolutionService>

async function runSacWrite(controller: string, body: Record<string, unknown>, currentUrl?: string): Promise<void> {
  const tab = await findActiveSacTab()
  if (!tab?.id) throw sacResolutionError('unauthorized', 'Nenhuma guia ativa do SAC24 foi encontrada.')

  const payload: Record<string, unknown> = { controller, body, sessionType: 'mini' }
  if (currentUrl) {
    payload.currentUrl = currentUrl
  }
  const encoded = encodeFormData(payload)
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
  return Object.assign(new Error(message), { kind })
}

// Chrome serializes this function without its module scope, so it must be
// fully self-contained (all encoding is done before injection via encodeFormData).
async function performSacWriteRequest(encodedBody: string): Promise<unknown> {
  const DEADLINE_MS = 15000
  const deadline = Date.now() + DEADLINE_MS
  const abortController = new AbortController()
  const timeoutError = new Error('SAC request deadline exceeded')

  let timeoutTimer: ReturnType<typeof setTimeout> | undefined
  let sleepTimer: ReturnType<typeof setTimeout> | undefined

  function cleanupTimers() {
    if (timeoutTimer !== undefined) {
      clearTimeout(timeoutTimer)
      timeoutTimer = undefined
    }
    if (sleepTimer !== undefined) {
      clearTimeout(sleepTimer)
      sleepTimer = undefined
    }
  }

  const deadlinePromise = new Promise<never>((_, reject) => {
    timeoutTimer = setTimeout(() => {
      timeoutTimer = undefined
      abortController.abort()
      reject(timeoutError)
    }, DEADLINE_MS)
  })

  function remainingMs(): number {
    return deadline - Date.now()
  }

  async function withinDeadline<T>(operation: Promise<T>): Promise<T> {
    if (remainingMs() <= 0) {
      abortController.abort()
      throw timeoutError
    }
    return await Promise.race([operation, deadlinePromise])
  }

  function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
      sleepTimer = setTimeout(() => {
        sleepTimer = undefined
        resolve()
      }, ms)
    })
  }

  function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
  }

  function timedOut(error: unknown): boolean {
    return error === timeoutError || abortController.signal.aborted || remainingMs() <= 0
  }

  function timeoutFailure() {
    return { kind: 'timeout', message: 'Tempo limite de 15 segundos excedido no SAC24.' }
  }

  function networkFailure() {
    return { kind: 'network', message: 'Falha de rede ao consultar o SAC24.' }
  }

  async function sendRequest(path: string, body: string): Promise<
    | { kind: 'response'; response: Response }
    | { kind: 'error'; error: { kind: string; message: string } }
  > {
    try {
      const response = await withinDeadline(fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
        credentials: 'include',
        signal: abortController.signal,
      }))
      return { kind: 'response', response }
    } catch (error) {
      return { kind: 'error', error: timedOut(error) ? timeoutFailure() : networkFailure() }
    }
  }

  async function handleResponse(response: Response): Promise<
    | { kind: 'error'; error: { kind: string; message: string } }
    | { kind: 'pending'; taskKey: string }
    | { kind: 'success'; data: unknown }
  > {
    if (response.status === 401 || response.url.includes('/login') || response.redirected) {
      return { kind: 'error', error: { kind: 'session-expired', message: 'Sessão do SAC24 expirada.' } }
    }
    if (!response.ok) {
      return { kind: 'error', error: { kind: 'network', message: `SAC24 respondeu com HTTP ${response.status}.` } }
    }

    let text: string
    try {
      text = await withinDeadline(response.text())
    } catch (error) {
      if (timedOut(error)) {
        return { kind: 'error', error: timeoutFailure() }
      }
      return { kind: 'error', error: networkFailure() }
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch {
      return { kind: 'error', error: { kind: 'parse', message: 'Não foi possível interpretar a resposta do SAC24.' } }
    }

    if (!isRecord(parsed)) {
      return { kind: 'error', error: { kind: 'parse', message: 'Não foi possível interpretar a resposta do SAC24.' } }
    }

    if (parsed.err !== null && parsed.err !== undefined) {
      return { kind: 'error', error: { kind: 'sac-error', message: String(parsed.err) } }
    }

    const ret = parsed.ret
    if (isRecord(ret) && ret.err !== null && ret.err !== undefined) {
      return { kind: 'error', error: { kind: 'sac-error', message: String(ret.err) } }
    }

    if (typeof parsed.taskKey === 'string' && parsed.taskKey) {
      return { kind: 'pending', taskKey: parsed.taskKey }
    }

    if (
      isRecord(ret)
      && Object.prototype.hasOwnProperty.call(ret, 'err')
      && ret.err === null
      && Object.prototype.hasOwnProperty.call(ret, 'data')
    ) {
      return { kind: 'success', data: ret.data }
    }

    return { kind: 'error', error: { kind: 'parse', message: 'Resposta do SAC24 não possui a estrutura esperada.' } }
  }

  try {
    const initialRequest = await sendRequest('/ajax/createAjaxTask', encodedBody)
    if (initialRequest.kind === 'error') {
      return { error: initialRequest.error }
    }

    let result = await handleResponse(initialRequest.response)
    if (result.kind === 'error') {
      return { error: result.error }
    }
    if (result.kind === 'success') {
      return { payload: { data: result.data } }
    }

    const taskKey = result.taskKey
    while (true) {
      const waitMs = Math.min(1000, remainingMs())
      if (waitMs <= 0 || abortController.signal.aborted) {
        return { error: timeoutFailure() }
      }

      try {
        await withinDeadline(sleep(waitMs))
      } catch {
        return { error: timeoutFailure() }
      }
      if (remainingMs() <= 0 || abortController.signal.aborted) {
        return { error: timeoutFailure() }
      }

      const checkRequest = await sendRequest(
        '/ajax/checkAjaxTask',
        'taskKey=' + encodeURIComponent(taskKey) + '&ignoreSession=true',
      )
      if (checkRequest.kind === 'error') {
        return { error: checkRequest.error }
      }

      result = await handleResponse(checkRequest.response)
      if (result.kind === 'error') {
        return { error: result.error }
      }
      if (result.kind === 'success') {
        return { payload: { data: result.data } }
      }
    }
  } finally {
    cleanupTimers()
  }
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
