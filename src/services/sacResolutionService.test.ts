import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSacResolutionService, encodeFormData } from './sacResolutionService'

describe('encodeFormData', () => {
  it('repete listas com sufixo [] e omite objetos vazios', () => {
    const body = encodeFormData({
      controller: 'sendNotification',
      methods: '',
      violations_ids: ['878554580', '123'],
      files: {},
      nested: { a: '1' },
    })
    const form = new URLSearchParams(body)
    expect(form.get('controller')).toBe('sendNotification')
    expect(form.getAll('violations_ids[]')).toEqual(['878554580', '123'])
    expect(form.get('methods')).toBe('')
    expect(form.get('nested[a]')).toBe('1')
    expect(body).not.toContain('files')
  })
})

describe('createSacResolutionService', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('chrome', {
      tabs: { query: vi.fn().mockResolvedValue([{ id: 42, active: true, url: 'https://rs.sac24.com.br/home' }]) },
      scripting: {
        executeScript: vi.fn(async ({ func, args }: { func: Function; args: unknown[] }) => {
          const injected = new Function(`return (${func.toString()})`)()
          return [{ result: await injected(...args) }]
        }),
      },
    })
  })

  afterEach(() => vi.unstubAllGlobals())

  function formBody() {
    const [path, options] = fetchMock.mock.calls[0]
    return { path, form: new URLSearchParams(options.body) }
  }

  it('envia tratamento de jammers com o controller documentado', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ret: { err: null, data: {} } })))
    const service = createSacResolutionService()
    await service.handleSuspicious('68920', 'SUBSTANTIATED', 'Confirmado')

    const { path, form } = formBody()
    expect(path).toBe('/ajax/createAjaxTask')
    expect(form.get('controller')).toBe('saveStrangerThingHandle')
    expect(form.get('body[event_id]')).toBe('68920')
    expect(form.get('body[status]')).toBe('SUBSTANTIATED')
    expect(form.get('body[description]')).toBe('Confirmado')
  })

  it('envia notificação de violações com lista de ids', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ret: { err: null, data: {} } })))
    await createSacResolutionService().notifyViolations({
      violationIds: ['1', '2'],
      description: 'Teste',
      dateInit: '2026-09-25 10:00:00',
      dateEnd: '2026-09-25 10:00:00',
    })
    const { form } = formBody()
    expect(form.get('controller')).toBe('sendNotification')
    expect(form.getAll('body[violations_ids][]')).toEqual(['1', '2'])
    expect(form.get('body[description]')).toBe('Teste')
    expect(form.get('body[date_init]')).toBe('2026-09-25 10:00:00')
  })

  it('envia justificativa com o controller descoberto', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ret: { err: null, data: { justifications_ids: ['J1'] } } })))
    await createSacResolutionService().justifyViolations({
      violationIds: ['1'],
      status: 'Procedente',
      description: 'Confirmada',
      dateInit: '2026-09-25 10:00:00',
      dateEnd: '2026-09-25 10:00:00',
    })
    const { form } = formBody()
    expect(form.get('controller')).toBe('saveJustification')
    expect(form.getAll('body[violations_ids][]')).toEqual(['1'])
    expect(form.get('body[status]')).toBe('Procedente')
    expect(form.get('body[description]')).toBe('Confirmada')
  })

  it('propaga erro de negócio do SAC24 como sac-error', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ret: { err: 'Violação já justificada' } })))
    await expect(createSacResolutionService().justifyViolations({
      violationIds: ['1'], status: 'Procedente', description: 'x', dateInit: 'd', dateEnd: 'd',
    })).rejects.toMatchObject({ kind: 'sac-error', message: 'Violação já justificada' })
  })

  it('propaga sessão expirada', async () => {
    fetchMock.mockResolvedValue(new Response('', { status: 401 }))
    await expect(createSacResolutionService().handleSuspicious('1', 'SUBSTANTIATED', 'x')).rejects.toMatchObject({ kind: 'session-expired' })
  })
})