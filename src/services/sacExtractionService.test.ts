import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSacExtractionService } from './sacExtractionService'

describe('sacExtractionService', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('chrome', {
      tabs: { query: vi.fn().mockResolvedValue([{ id: 42, active: true, url: 'https://rs.sac24.com.br/home' }]) },
      scripting: {
        executeScript: vi.fn(async ({ func, args }: { func: Function; args: unknown[] }) => {
          // Like Chrome, execute only the serialized function, without module helpers.
          const injected = new Function(`return (${func.toString()})`)()
          return [{ result: await injected(...args) }]
        }),
      },
    })
  })

  afterEach(() => vi.unstubAllGlobals())

  function ajaxData(data: unknown) {
    return new Response(JSON.stringify({ ret: { err: null, data } }))
  }

  it('consulta os seriais únicos em lotes de 5.000 e normaliza os status', async () => {
    const offendersInfo = Array.from({ length: 5_001 }, (_, i) => [`${i + 1}`])
    fetchMock.mockResolvedValueOnce(ajaxData({
      keysOrderDefinitionArray: ['offender_device'], offendersInfo,
    })).mockImplementation((_path, options) => {
      const form = new URLSearchParams(options.body)
      const devices = form.getAll('body[serial_list][]').map((serial) => ({
        serial_number: serial,
        id_status: serial === '1' ? 'NOTA_FISCAL' : 'MANUTENCAO',
        status: serial === '1' ? 'NOTA_FISCAL' : 'Inspeção',
      }))
      return Promise.resolve(ajaxData(devices))
    })
    const progress = vi.fn()
    const result = await createSacExtractionService().extractMonitored(progress)
    expect(result.statuses.size).toBe(5_001)
    expect(result.statuses.get('1')).toBe('Perdido Nota Fiscal')
    expect(result.statuses.get('5001')).toBe('Inspeção')
    expect(progress).toHaveBeenLastCalledWith(2, 2)
    const requests = fetchMock.mock.calls
    expect(new URLSearchParams(requests[0]![1].body).get('controller')).toBe('getOffendersCrudListData')
    const firstBatch = new URLSearchParams(requests[1]![1].body)
    const secondBatch = new URLSearchParams(requests[2]![1].body)
    expect(firstBatch.get('controller')).toBe('getDevices')
    expect(firstBatch.get('currentUrl')).toBe('https://rs.sac24.com.br/devicesReallocation')
    expect(firstBatch.getAll('body[serial_list][]')).toHaveLength(5_000)
    expect(secondBatch.getAll('body[serial_list][]')).toEqual(['5001'])
  })

  it('rejeita dispositivo duplicado ou não solicitado', async () => {
    fetchMock.mockResolvedValueOnce(ajaxData({
      keysOrderDefinitionArray: ['offender_device'], offendersInfo: [['123']],
    })).mockResolvedValueOnce(ajaxData([
      { serial_number: '123', id_status: 'ATIVO', status: 'Ativo' },
      { serial_number: '123', id_status: 'ATIVO', status: 'Ativo' },
    ]))
    await expect(createSacExtractionService().extractMonitored(vi.fn())).rejects.toMatchObject({ kind: 'parse' })
  })

  it('executa jammers sem closures e interpreta ret.data com filtros de listas', async () => {
    const event = { eventId: 'event-1', offenderId: 123, category: 'jamming' }
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      ret: { err: null, data: { strangerThings: [event], offendersDictionary: {}, usersDictionary: {} } },
    })))

    const result = await createSacExtractionService().extractSuspicious({
      initDate: '2026-09-25 00:00:00',
      endDate: '2026-10-01 23:59:59',
      regions: ['10ª Região', '1ª Região'],
      categories: ['jamming', 'metal'],
      locationsIds: ['6', '7'],
      locationsNames: ['IPME 10', 'Complexo Charqueadas'],
      strangerThingsHandledEvents: false,
    })

    expect(result).toEqual({ events: [event], offenders: {}, users: {}, locations: {} })
    const [path, options] = fetchMock.mock.calls[0]
    expect(path).toBe('/ajax/createAjaxTask')
    expect(options.credentials).toBe('include')
    const form = new URLSearchParams(options.body)
    expect(form.get('controller')).toBe('getStrangerThingsEvents')
    expect(form.getAll('body[regions][]')).toEqual(['10ª Região', '1ª Região'])
    expect(form.getAll('body[categories][]')).toEqual(['jamming', 'metal'])
    expect(form.getAll('body[locationsIds][]')).toEqual(['6', '7'])
    expect(form.getAll('body[locationsNames][]')).toEqual(['IPME 10', 'Complexo Charqueadas'])
    expect(form.get('body[strangerThingsHandledEvents]')).toBe('false')
  })

  it('aceita lista vazia mas rejeita resposta malformada', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ret: { data: { strangerThings: [] } } })))
    expect((await createSacExtractionService().extractSuspicious({})).events).toEqual([])
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ret: {} })))
    await expect(createSacExtractionService().extractSuspicious({})).rejects.toMatchObject({ kind: 'parse' })
  })

  it('propaga sessão expirada em vez de retornar uma extração vazia', async () => {
    fetchMock.mockResolvedValue(new Response('', { status: 401 }))
    await expect(createSacExtractionService().extractSuspicious({})).rejects.toMatchObject({ kind: 'session-expired' })
  })
})
