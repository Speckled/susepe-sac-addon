import type { GoogleApiError } from '../types/google'

export class GoogleApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message)
  }
}

export interface GoogleApiClient {
  request<T>(path: string, options?: RequestInit): Promise<T>
}

const SHEETS_WRITE_INTERVAL_MS = 1100 // Stay below Sheets' 60 writes/minute/user quota.
const MAX_RATE_LIMIT_RETRIES = 7
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export function createGoogleApiClient(
  getToken: () => Promise<string>,
  onRateLimit?: (delayMs: number) => void,
): GoogleApiClient {
  let nextWriteAt = 0

  async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
    let response: Response
    for (let attempt = 0; ; attempt++) {
      const token = await getToken()
      if (new URL(path).hostname === 'sheets.googleapis.com' &&
          path.includes(':append') &&
          ['POST', 'PUT', 'PATCH', 'DELETE'].includes(options.method?.toUpperCase() ?? 'GET')) {
        const delay = Math.max(0, nextWriteAt - Date.now())
        nextWriteAt = Date.now() + delay + SHEETS_WRITE_INTERVAL_MS
        if (delay > 0) await wait(delay)
      }
      response = await fetch(path, {
        ...options,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(options.headers ?? {}),
        },
      })

      // Only retry explicit quota rejections. An append with a network/5xx failure
      // may already have committed, so retrying it blindly could duplicate rows.
      if (response.status !== 429 || attempt >= MAX_RATE_LIMIT_RETRIES) break
      const retryAfter = response.headers.get('Retry-After')
      const retryAfterMs = retryAfter === null ? 0 : /^\d+(\.\d+)?$/.test(retryAfter)
        ? Number(retryAfter) * 1000
        : Math.max(0, Date.parse(retryAfter) - Date.now()) || 0
      const delay = Math.max(retryAfterMs, 2 ** attempt * 1000 + Math.random() * 1000)
      await response.text()
      onRateLimit?.(delay)
      await wait(delay)
    }

    if (response.status === 401) {
      throw new GoogleApiRequestError('A sessão do Google expirou. Faça login novamente.', 401, 'UNAUTHENTICATED')
    }

    const bodyText = await response.text()
    let parsed: GoogleApiError | undefined
    try {
      parsed = JSON.parse(bodyText) as GoogleApiError
    } catch {
      parsed = undefined
    }

    if (!response.ok) {
      const message = parsed?.error?.message ?? `Erro ${response.status} na API do Google.`
      throw new GoogleApiRequestError(message, response.status, parsed?.error?.status)
    }

    if (!bodyText) {
      return undefined as T
    }

    return JSON.parse(bodyText) as T
  }

  return { request }
}
