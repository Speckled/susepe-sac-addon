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

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  function formBody() {
    const [path, options] = fetchMock.mock.calls[0]
    return { path, form: new URLSearchParams(options.body) }
  }

  it('envia tratamento de jammers com body[eventId] exigido pelo SAC24', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ret: { err: null, data: {} } })))
    const service = createSacResolutionService()
    await service.handleSuspicious('68920', 'SUBSTANTIATED', 'Confirmado')

    const { path, form } = formBody()
    expect(path).toBe('/ajax/createAjaxTask')
    expect(form.get('controller')).toBe('saveStrangerThingHandle')
    expect(form.get('currentUrl')).toBe('https://rs.sac24.com.br/strangerThings')
    expect(form.get('body[eventId]')).toBe('68920')
    expect(form.has('body[event_id]')).toBe(false)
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
      offenderIds: ['2940'],
      status: 'Procedente',
      description: 'Confirmada',
      dateInit: '2026-09-25 10:00:00',
      dateEnd: '2026-09-25 10:00:00',
    })
    const { form } = formBody()
    expect(form.get('controller')).toBe('saveJustification')
    expect(form.getAll('body[violations_ids][]')).toEqual(['1'])
    expect(form.getAll('body[offenders_ids][]')).toEqual(['2940'])
    expect(form.get('body[status]')).toBe('Procedente')
    expect(form.get('body[description]')).toBe('Confirmada')
  })

  it('propaga erro de negócio do SAC24 como sac-error', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ret: { err: 'Violação já justificada' } })))
    await expect(createSacResolutionService().justifyViolations({
      violationIds: ['1'], offenderIds: ['2'], status: 'Procedente', description: 'x', dateInit: 'd', dateEnd: 'd',
    })).rejects.toMatchObject({ kind: 'sac-error', message: 'Violação já justificada' })
  })

  it('propaga sessão expirada', async () => {
    fetchMock.mockResolvedValue(new Response('', { status: 401 }))
    await expect(createSacResolutionService().handleSuspicious('1', 'SUBSTANTIATED', 'x')).rejects.toMatchObject({ kind: 'session-expired' })
  })

  it('processa respostas pending repetidas e conclui sem timers pendentes', async () => {
    vi.useFakeTimers()
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ taskKey: 'task-original' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ taskKey: 'task-original' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ taskKey: 'task-original' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ret: { err: null, data: { ok: true } } })))

    const promise = createSacResolutionService().handleSuspicious('68920', 'SUBSTANTIATED', 'Confirmado')
    await vi.advanceTimersByTimeAsync(3000)
    await promise

    expect(fetchMock).toHaveBeenCalledTimes(4)
    expect(fetchMock.mock.calls[0][0]).toBe('/ajax/createAjaxTask')
    expect(fetchMock.mock.calls[1][0]).toBe('/ajax/checkAjaxTask')
    expect(fetchMock.mock.calls[1][1].body).toBe('taskKey=task-original&ignoreSession=true')
    expect(fetchMock.mock.calls[2][0]).toBe('/ajax/checkAjaxTask')
    expect(fetchMock.mock.calls[2][1].body).toBe('taskKey=task-original&ignoreSession=true')
    expect(fetchMock.mock.calls[3][1].body).toBe('taskKey=task-original&ignoreSession=true')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('propaga sessão expirada durante polling no checkAjaxTask', async () => {
    vi.useFakeTimers()
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ taskKey: 'task-123' })))
      .mockResolvedValueOnce(new Response('', { status: 401 }))

    const promise = createSacResolutionService().handleSuspicious('1', 'SUBSTANTIATED', 'x')
    const expectation = expect(promise).rejects.toMatchObject({
      kind: 'session-expired',
      message: 'Sessão do SAC24 expirada.',
    })
    await vi.advanceTimersByTimeAsync(1000)
    await expectation
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each([
    { ret: {} },
    { ret: [] },
    { ret: { err: null } },
    { ret: { data: {} } },
  ])('rejeita conclusão inicial malformada: $ret', async (responseBody) => {
    vi.useFakeTimers()
    fetchMock.mockResolvedValue(new Response(JSON.stringify(responseBody)))

    await expect(createSacResolutionService().handleSuspicious('1', 'SUBSTANTIATED', 'x')).rejects.toMatchObject({
      kind: 'parse',
      message: expect.stringContaining('estrutura esperada'),
    })
    expect(vi.getTimerCount()).toBe(0)
  })

  it('rejeita conclusão malformada durante o polling e limpa os timers', async () => {
    vi.useFakeTimers()
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ taskKey: 'task-123' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ret: [] })))

    const promise = createSacResolutionService().handleSuspicious('1', 'SUBSTANTIATED', 'x')
    const expectation = expect(promise).rejects.toMatchObject({
      kind: 'parse',
      message: expect.stringContaining('estrutura esperada'),
    })
    await vi.advanceTimersByTimeAsync(1000)
    await expectation
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each(['initial', 'poll'] as const)('rejeita JSON inválido na resposta %s', async (stage) => {
    vi.useFakeTimers()
    if (stage === 'initial') {
      fetchMock.mockResolvedValue(new Response('<html>Resposta inválida</html>'))
    } else {
      fetchMock
        .mockResolvedValueOnce(new Response(JSON.stringify({ taskKey: 'task-123' })))
        .mockResolvedValueOnce(new Response('<html>Resposta inválida</html>'))
    }

    const promise = createSacResolutionService().handleSuspicious('1', 'SUBSTANTIATED', 'x')
    const expectation = expect(promise).rejects.toMatchObject({ kind: 'parse' })
    if (stage === 'poll') await vi.advanceTimersByTimeAsync(1000)
    await expectation
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each(['initial', 'poll'] as const)('classifica HTTP inválido na resposta %s', async (stage) => {
    vi.useFakeTimers()
    if (stage === 'initial') {
      fetchMock.mockResolvedValue(new Response('', { status: 503 }))
    } else {
      fetchMock
        .mockResolvedValueOnce(new Response(JSON.stringify({ taskKey: 'task-123' })))
        .mockResolvedValueOnce(new Response('', { status: 503 }))
    }

    const promise = createSacResolutionService().handleSuspicious('1', 'SUBSTANTIATED', 'x')
    const expectation = expect(promise).rejects.toMatchObject({
      kind: 'network',
      message: 'SAC24 respondeu com HTTP 503.',
    })
    if (stage === 'poll') await vi.advanceTimersByTimeAsync(1000)
    await expectation
    expect(vi.getTimerCount()).toBe(0)
  })

  it('interrompe e falha por timeout quando o fetch inicial excede 15 segundos', async () => {
    vi.useFakeTimers()
    let aborted = false
    fetchMock.mockImplementation((_url, options) => {
      return new Promise((_resolve, reject) => {
        options?.signal?.addEventListener('abort', () => {
          aborted = true
          reject(new DOMException('The user aborted a request.', 'AbortError'))
        })
      })
    })

    const promise = createSacResolutionService().handleSuspicious('1', 'SUBSTANTIATED', 'x')
    const expectation = expect(promise).rejects.toMatchObject({
      kind: 'timeout',
      message: expect.stringContaining('15 segundos'),
    })

    await vi.advanceTimersByTimeAsync(15001)
    await expectation
    expect(aborted).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('interrompe uma leitura pendente do corpo inicial no prazo global', async () => {
    vi.useFakeTimers()
    const response = new Response('')
    vi.spyOn(response, 'text').mockImplementation(() => new Promise<string>(() => {}))
    fetchMock.mockResolvedValue(response)

    const promise = createSacResolutionService().handleSuspicious('1', 'SUBSTANTIATED', 'x')
    const expectation = expect(promise).rejects.toMatchObject({
      kind: 'timeout',
      message: expect.stringContaining('15 segundos'),
    })

    await vi.advanceTimersByTimeAsync(15000)
    await expectation
    expect(vi.getTimerCount()).toBe(0)
  })

  it('interrompe um fetch pendente durante o polling no prazo global', async () => {
    vi.useFakeTimers()
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ taskKey: 'poll-task' })))
      .mockImplementationOnce((_url, options) => new Promise((_resolve, reject) => {
        options?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
      }))

    const promise = createSacResolutionService().handleSuspicious('1', 'SUBSTANTIATED', 'x')
    const expectation = expect(promise).rejects.toMatchObject({
      kind: 'timeout',
      message: expect.stringContaining('15 segundos'),
    })
    await vi.advanceTimersByTimeAsync(15000)
    await expectation

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('mantém um único prazo durante respostas pending repetidas', async () => {
    vi.useFakeTimers()
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ taskKey: 'poll-task' })))

    const promise = createSacResolutionService().handleSuspicious('1', 'SUBSTANTIATED', 'x')
    const expectation = expect(promise).rejects.toMatchObject({ kind: 'timeout' })
    await vi.advanceTimersByTimeAsync(15000)
    await expectation

    expect(fetchMock.mock.calls.filter(([path]) => path === '/ajax/createAjaxTask')).toHaveLength(1)
    expect(fetchMock.mock.calls.filter(([path]) => path === '/ajax/checkAjaxTask').length).toBeGreaterThan(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('interrompe uma leitura pendente do corpo durante o polling no prazo global', async () => {
    vi.useFakeTimers()
    const response = new Response('')
    vi.spyOn(response, 'text').mockImplementation(() => new Promise<string>(() => {}))
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ taskKey: 'poll-task' })))
      .mockResolvedValueOnce(response)

    const promise = createSacResolutionService().handleSuspicious('1', 'SUBSTANTIATED', 'x')
    const expectation = expect(promise).rejects.toMatchObject({
      kind: 'timeout',
      message: expect.stringContaining('15 segundos'),
    })
    await vi.advanceTimersByTimeAsync(15000)
    await expectation

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('não deixa timers pendentes após sucesso imediato', async () => {
    vi.useFakeTimers()
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ret: { err: null, data: {} } })))

    await createSacResolutionService().handleSuspicious('1', 'SUBSTANTIATED', 'x')

    expect(vi.getTimerCount()).toBe(0)
  })

  it('não deixa timers pendentes após falha imediata', async () => {
    vi.useFakeTimers()
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ret: { err: 'Falha de validação' } })))

    await expect(createSacResolutionService().handleSuspicious('1', 'SUBSTANTIATED', 'x')).rejects.toMatchObject({
      kind: 'sac-error',
      message: 'Falha de validação',
    })

    expect(vi.getTimerCount()).toBe(0)
  })
})
