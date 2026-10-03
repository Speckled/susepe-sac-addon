import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGoogleApiClient } from './googleApi'

const appendUrl = 'https://sheets.googleapis.com/v4/spreadsheets/test/values/Violations:append'
const write = { method: 'POST', body: JSON.stringify({ values: [['123']] }) }

describe('googleApi quotas', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-10-01T12:00:00Z'))
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('limita 101 lotes a menos de 60 escritas por minuto', async () => {
    const starts: number[] = []
    fetchMock.mockImplementation(async () => {
      starts.push(Date.now())
      return new Response('{}')
    })
    const client = createGoogleApiClient(async () => 'token')
    const pending = (async () => {
      for (let i = 0; i < 101; i++) await client.request(appendUrl, write)
    })()
    await vi.runAllTimersAsync()
    await pending
    expect(starts).toHaveLength(101)
    for (let i = 1; i < starts.length; i++) expect(starts[i] - starts[i - 1]).toBeGreaterThanOrEqual(1100)
  })

  it('repete o mesmo lote após 429 respeitando Retry-After', async () => {
    const starts: number[] = []
    fetchMock.mockImplementation(async () => {
      starts.push(Date.now())
      return starts.length === 1
        ? new Response('{"error":{"message":"Quota exceeded"}}', { status: 429, headers: { 'Retry-After': '60' } })
        : new Response('{"updates":{"updatedRows":1}}')
    })
    const onRateLimit = vi.fn()
    const client = createGoogleApiClient(async () => 'token', onRateLimit)
    const pending = client.request(appendUrl, write)
    await vi.runAllTimersAsync()
    await expect(pending).resolves.toEqual({ updates: { updatedRows: 1 } })
    expect(starts[1] - starts[0]).toBe(60000)
    expect(fetchMock.mock.calls[1]).toEqual(fetchMock.mock.calls[0])
    expect(onRateLimit).toHaveBeenCalledWith(60000)
  })

  it('encerra tentativas de quota com backoff limitado', async () => {
    fetchMock.mockImplementation(async () => new Response('{"error":{"message":"Quota exceeded"}}', { status: 429 }))
    const pending = createGoogleApiClient(async () => 'token').request(appendUrl, write)
    const assertion = expect(pending).rejects.toMatchObject({ status: 429, message: 'Quota exceeded' })
    await vi.runAllTimersAsync()
    await assertion
    expect(fetchMock).toHaveBeenCalledTimes(8)
  })

  it.each([400, 401, 403, 500, 503])('não repete append com HTTP %s', async (status) => {
    fetchMock.mockResolvedValue(new Response('{"error":{"message":"Rejected"}}', { status }))
    await expect(createGoogleApiClient(async () => 'token').request(appendUrl, write)).rejects.toMatchObject({ status })
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('não repete append cujo resultado é desconhecido por falha de rede', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(createGoogleApiClient(async () => 'token').request(appendUrl, write)).rejects.toThrow('Failed to fetch')
    expect(fetchMock).toHaveBeenCalledOnce()
  })
})
