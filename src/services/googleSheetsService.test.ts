import { describe, expect, it, vi } from 'vitest'
import { a1Quote, a1Range, createGoogleSheetsService } from './googleSheetsService'

describe('a1Quote', () => {
  it('sempre envolve títulos em aspas simples', () => {
    expect(a1Quote('Violações')).toBe("'Violações'")
    expect(a1Quote('Jammers')).toBe("'Jammers'")
    expect(a1Quote('Jammers_2026')).toBe("'Jammers_2026'")
  })

  it('escapa apóstrofos internos duplicando-os', () => {
    expect(a1Quote("Dia'01")).toBe("'Dia''01'")
    expect(a1Quote('com espaço')).toBe("'com espaço'")
  })
})

describe('a1Range', () => {
  it('monta intervalo A1 com nome citado', () => {
    expect(a1Range('Violações', 'A1:B1')).toBe("'Violações'!A1:B1")
    expect(a1Range('Jammers', 'A:A')).toBe("'Jammers'!A:A")
  })
})

describe('googleSheetsService', () => {
  function fakeClient() {
    return {
      request: vi.fn().mockRejectedValue(new Error('Unexpected call')),
    }
  }

  function metadata(sheets: Array<{ title: string; rowCount?: number; columnCount?: number }>) {
    return {
      spreadsheetId: 'sheet-1',
      properties: { title: 'sac-addon-sheet' },
      sheets: sheets.map((sheet, index) => ({
        properties: {
          sheetId: index,
          title: sheet.title,
          gridProperties: { rowCount: sheet.rowCount ?? 1000, columnCount: sheet.columnCount ?? 26 },
        },
      })),
    }
  }

  function batchClearCalls(client: { request: ReturnType<typeof vi.fn> }) {
    return client.request.mock.calls.filter(([path]) => String(path).includes(':batchClear'))
  }

  function clientWith(sheets: Array<{ title: string; rowCount?: number; columnCount?: number }>) {
    const client = fakeClient()
    client.request.mockResolvedValueOnce(metadata(sheets)).mockResolvedValue({})
    return client
  }

  function config(name: string) {
    return { name, headers: [] as string[] }
  }

  it('limpa as linhas de dados das abas solicitadas preservando o cabeçalho', async () => {
    const client = clientWith([{ title: 'Violações' }, { title: 'Jammers' }])
    const sheets = createGoogleSheetsService(client)

    await sheets.clearDataRows('sheet-1', [config('Violações'), config('Jammers')])

    const calls = batchClearCalls(client)
    expect(calls).toHaveLength(1)
    expect(calls[0][0]).toBe('https://sheets.googleapis.com/v4/spreadsheets/sheet-1/values:batchClear')
    expect(JSON.parse(calls[0][1].body)).toEqual({
      ranges: ["'Violações'!A2:Z1000", "'Jammers'!A2:Z1000"],
    })
  })

  it('usa limpeza somente de valores sem alterar estrutura ou formatação', async () => {
    const client = clientWith([{ title: 'Violações' }])
    const sheets = createGoogleSheetsService(client)

    await sheets.clearDataRows('sheet-1', [config('Violações')])

    const urls = client.request.mock.calls.map(([path]) => String(path))
    expect(urls.some((url) => url.includes(':batchUpdate'))).toBe(false)
    expect(urls).toEqual([
      expect.stringContaining('/v4/spreadsheets/sheet-1?fields='),
      'https://sheets.googleapis.com/v4/spreadsheets/sheet-1/values:batchClear',
    ])
    expect(batchClearCalls(client)[0][1]).toMatchObject({ method: 'POST' })
  })

  it('cobre todas as colunas da grade, inclusive além da letra Z', async () => {
    const client = clientWith([{ title: 'Violações', columnCount: 30, rowCount: 12 }])
    const sheets = createGoogleSheetsService(client)

    await sheets.clearDataRows('sheet-1', [config('Violações')])

    expect(JSON.parse(batchClearCalls(client)[0][1].body)).toEqual({ ranges: ["'Violações'!A2:AD12"] })
  })

  it('limpa somente a aba solicitada e ignora as demais abas da planilha', async () => {
    const client = clientWith([
      { title: 'Violações' }, { title: 'Jammers' }, { title: 'Resolução' }, { title: 'Pessoal' },
    ])
    const sheets = createGoogleSheetsService(client)

    await sheets.clearDataRows('sheet-1', [config('Jammers')])

    expect(JSON.parse(batchClearCalls(client)[0][1].body)).toEqual({ ranges: ["'Jammers'!A2:Z1000"] })
  })

  it('relata as abas ausentes antes de limpar qualquer conteúdo', async () => {
    const client = clientWith([{ title: 'Violações' }])
    const sheets = createGoogleSheetsService(client)

    await expect(sheets.clearDataRows('sheet-1', [config('Violações'), config('Jammers')])).rejects.toThrow(/"Jammers"/)
    expect(batchClearCalls(client)).toHaveLength(0)
  })

  it('ignora grades que contêm apenas o cabeçalho', async () => {
    const client = clientWith([{ title: 'Violações', rowCount: 1 }])
    const sheets = createGoogleSheetsService(client)

    await sheets.clearDataRows('sheet-1', [config('Violações')])

    expect(batchClearCalls(client)).toHaveLength(0)
  })

  it('propaga erros da API de planilhas', async () => {
    const client = fakeClient()
    client.request
      .mockResolvedValueOnce(metadata([{ title: 'Violações' }]))
      .mockRejectedValueOnce(new Error('Permission denied'))
    const sheets = createGoogleSheetsService(client)

    await expect(sheets.clearDataRows('sheet-1', [config('Violações')])).rejects.toThrow('Permission denied')
  })

  it('adiciona aba inexistente e grava cabeçalhos', async () => {
    const client = fakeClient()
    client.request
      .mockResolvedValueOnce({
        spreadsheetId: 'sheet-1',
        properties: { title: 'sac-addon-sheet' },
        sheets: [{ properties: { sheetId: 0, title: 'Sheet1', gridProperties: { rowCount: 1000, columnCount: 26 } } }],
      })
      .mockResolvedValueOnce({
        replies: [{ addSheet: { properties: { sheetId: 12345, title: 'Jammers', gridProperties: { rowCount: 1000, columnCount: 26 } } } }],
      })
      .mockResolvedValueOnce({})

    const sheets = createGoogleSheetsService(client)
    await sheets.ensureWorksheet('sheet-1', { name: 'Jammers', headers: ['ViolationId', 'Status'] })

    const urls = client.request.mock.calls.map((call) => String(call[0]))
    expect(urls.some((url) => url.includes(':batchUpdate'))).toBe(true)
    expect(urls.some((url) => url.includes('/values/'))).toBe(true)
    expect(client.request).toHaveBeenCalledWith(
      `https://sheets.googleapis.com/v4/spreadsheets/sheet-1/values/${encodeURIComponent("'Jammers'!A1:B1")}?valueInputOption=RAW`,
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ values: [['ViolationId', 'Status']], majorDimension: 'ROWS' }),
      }),
    )
  })

  it('adiciona registros usando opções válidas da API de planilhas', async () => {
    const client = fakeClient()
    client.request.mockResolvedValueOnce({ updates: { updatedRows: 1 } })
    const sheets = createGoogleSheetsService(client)

    expect(await sheets.appendRows('sheet-1', 'Jammers', [['123', 'Open']])).toBe(1)
    expect(client.request).toHaveBeenCalledWith(
      `https://sheets.googleapis.com/v4/spreadsheets/sheet-1/values/${encodeURIComponent("'Jammers'")}:append?valueInputOption=RAW`,
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('reinicializa aba com cabeçalho incorreto limpando valores e aplicando cabeçalho e dropdowns', async () => {
    const client = fakeClient()
    client.request
      .mockResolvedValueOnce({
        spreadsheetId: 'sheet-1',
        properties: { title: 'sac-addon-sheet' },
        sheets: [{ properties: { sheetId: 10, title: 'Jammers', gridProperties: { rowCount: 50, columnCount: 26 } } }],
      })
      .mockResolvedValueOnce({ values: [['ViolationId', 'Wrong'], ['data1', 'data2']] }) // row 1 & row 2
      .mockResolvedValueOnce({}) // batchClear
      .mockResolvedValueOnce({}) // write header
      .mockResolvedValueOnce({}) // data validation

    const sheets = createGoogleSheetsService(client)
    const result = await sheets.ensureWorksheet('sheet-1', {
      name: 'Jammers',
      headers: ['ViolationId', 'Procedência'],
      validations: [{ columnHeader: 'Procedência', options: ['A', 'B'] }],
    })

    expect(result).toMatchObject({ sheetId: 10, reset: true })
    const batchClearCall = client.request.mock.calls.find(([path]) => String(path).includes(':batchClear'))
    expect(batchClearCall).toBeDefined()
    expect(JSON.parse(batchClearCall![1].body)).toEqual({ ranges: ["'Jammers'!A1:Z50"] })
  })

  it('reinicializa aba quando o cabeçalho está ausente mas há dados abaixo', async () => {
    const client = fakeClient()
    client.request
      .mockResolvedValueOnce({
        spreadsheetId: 'sheet-1',
        properties: { title: 'sac-addon-sheet' },
        sheets: [{ properties: { sheetId: 10, title: 'Jammers', gridProperties: { rowCount: 50, columnCount: 26 } } }],
      })
      .mockResolvedValueOnce({ values: [[], [], ['dados-sem-cabecalho', 'valor']] })
      .mockResolvedValueOnce({}) // batchClear
      .mockResolvedValueOnce({}) // write header

    const sheets = createGoogleSheetsService(client)
    const result = await sheets.ensureWorksheet('sheet-1', {
      name: 'Jammers',
      headers: ['ViolationId', 'Procedência'],
    })

    expect(result).toMatchObject({ sheetId: 10, reset: true })
    const batchClearCall = client.request.mock.calls.find(([path]) => String(path).includes(':batchClear'))
    expect(batchClearCall).toBeDefined()
  })

  it('reinicializa aba sem cabeçalho mesmo quando os dados começam depois da segunda linha', async () => {
    const client = fakeClient()
    client.request
      .mockResolvedValueOnce(metadata([{ title: 'Jammers', rowCount: 50 }]))
      .mockResolvedValueOnce({ values: [[], [], ['dados-na-terceira-linha']] })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})

    const sheets = createGoogleSheetsService(client)
    const result = await sheets.ensureWorksheet('sheet-1', {
      name: 'Jammers',
      headers: ['EventId', 'Procedência'],
    })

    expect(result).toMatchObject({ reset: true })
    expect(batchClearCalls(client)).toHaveLength(1)
    const inspectedUrl = String(client.request.mock.calls[1][0])
    expect(decodeURIComponent(inspectedUrl)).toContain("'Jammers'!A1:Z1")
  })

  it('reinicializa aba quando há células extras no cabeçalho', async () => {
    const client = fakeClient()
    client.request
      .mockResolvedValueOnce({
        spreadsheetId: 'sheet-1',
        properties: { title: 'sac-addon-sheet' },
        sheets: [{ properties: { sheetId: 10, title: 'Jammers', gridProperties: { rowCount: 50, columnCount: 26 } } }],
      })
      .mockResolvedValueOnce({ values: [['ViolationId', 'Procedência', 'ExtraHeader']] })
      .mockResolvedValueOnce({}) // batchClear
      .mockResolvedValueOnce({}) // write header

    const sheets = createGoogleSheetsService(client)
    const result = await sheets.ensureWorksheet('sheet-1', {
      name: 'Jammers',
      headers: ['ViolationId', 'Procedência'],
    })

    expect(result).toMatchObject({ sheetId: 10, reset: true })
    const batchClearCall = client.request.mock.calls.find(([path]) => String(path).includes(':batchClear'))
    expect(batchClearCall).toBeDefined()
  })

  it('preserva dados quando o cabeçalho existente confere exatamente', async () => {
    const client = fakeClient()
    client.request
      .mockResolvedValueOnce({
        spreadsheetId: 'sheet-1',
        properties: { title: 'sac-addon-sheet' },
        sheets: [{ properties: { sheetId: 10, title: 'Jammers', gridProperties: { rowCount: 50, columnCount: 26 } } }],
      })
      .mockResolvedValueOnce({ values: [['ViolationId', 'Procedência'], ['data-1', 'A']] })

    const sheets = createGoogleSheetsService(client)
    const result = await sheets.ensureWorksheet('sheet-1', {
      name: 'Jammers',
      headers: ['ViolationId', 'Procedência'],
    })

    expect(result).toMatchObject({ sheetId: 10, reset: false })
    const batchClearCall = client.request.mock.calls.find(([path]) => String(path).includes(':batchClear'))
    expect(batchClearCall).toBeUndefined()
  })

  it('expande colunas da grade quando columnCount for menor que o cabeçalho esperado', async () => {
    const client = fakeClient()
    client.request
      .mockResolvedValueOnce({
        spreadsheetId: 'sheet-1',
        properties: { title: 'sac-addon-sheet' },
        sheets: [{ properties: { sheetId: 10, title: 'Jammers', gridProperties: { rowCount: 50, columnCount: 2 } } }],
      })
      .mockResolvedValueOnce({}) // updateSheetProperties
      .mockResolvedValueOnce({ values: [['A', 'B', 'C']] })

    const sheets = createGoogleSheetsService(client)
    await sheets.ensureWorksheet('sheet-1', {
      name: 'Jammers',
      headers: ['A', 'B', 'C'],
    })

    const batchCalls = client.request.mock.calls.filter(([path]) => String(path).includes(':batchUpdate'))
    expect(batchCalls.some(([_, init]) => String(init?.body).includes('gridProperties.columnCount'))).toBe(true)
  })

  it('aceita sheetId 0 legítimo retornado na criação', async () => {
    const client = fakeClient()
    client.request
      .mockResolvedValueOnce({
        spreadsheetId: 'sheet-1',
        properties: { title: 'sac-addon-sheet' },
        sheets: [],
      })
      .mockResolvedValueOnce({
        replies: [{ addSheet: { properties: { sheetId: 0, title: 'Jammers', gridProperties: { rowCount: 1000, columnCount: 2 } } } }],
      })
      .mockResolvedValueOnce({}) // write header

    const sheets = createGoogleSheetsService(client)
    const result = await sheets.ensureWorksheet('sheet-1', {
      name: 'Jammers',
      headers: ['A', 'B'],
    })

    expect(result).toMatchObject({ sheetId: 0, reset: true })
  })

  it('falha explicitamente quando a criação não retorna nem permite recuperar o sheetId', async () => {
    const client = fakeClient()
    client.request
      .mockResolvedValueOnce(metadata([]))
      .mockResolvedValueOnce({ replies: [{}] })
      .mockResolvedValueOnce(metadata([]))

    const sheets = createGoogleSheetsService(client)
    await expect(sheets.ensureWorksheet('sheet-1', {
      name: 'Jammers',
      headers: ['EventId'],
    })).rejects.toThrow('Falha ao criar a aba "Jammers".')
  })

  it('propaga falha ao gravar o cabeçalho e não aplica dropdowns', async () => {
    const client = fakeClient()
    client.request
      .mockResolvedValueOnce(metadata([{ title: 'Jammers' }]))
      .mockResolvedValueOnce({ values: [] })
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error('Header write failed'))

    const sheets = createGoogleSheetsService(client)
    await expect(sheets.ensureWorksheet('sheet-1', {
      name: 'Jammers',
      headers: ['EventId', 'Procedência'],
      validations: [{ columnHeader: 'Procedência', options: ['Procedente'] }],
    })).rejects.toThrow('Header write failed')

    const validationCalls = client.request.mock.calls.filter(([, options]) =>
      String(options?.body).includes('setDataValidation'),
    )
    expect(validationCalls).toHaveLength(0)
  })

  it('propaga falha ao aplicar dropdowns depois de preparar o cabeçalho', async () => {
    const client = fakeClient()
    client.request
      .mockResolvedValueOnce(metadata([{ title: 'Jammers' }]))
      .mockResolvedValueOnce({ values: [] })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error('Dropdown failed'))

    const sheets = createGoogleSheetsService(client)
    await expect(sheets.ensureWorksheet('sheet-1', {
      name: 'Jammers',
      headers: ['EventId', 'Procedência'],
      validations: [{ columnHeader: 'Procedência', options: ['Procedente'] }],
    })).rejects.toThrow('Dropdown failed')
  })

  it('limpeza ordinária reaplica dropdowns mesmo com área de dados vazia', async () => {
    const client = fakeClient()
    client.request
      .mockResolvedValueOnce(metadata([{ title: 'Violações', rowCount: 1 }]))
      .mockResolvedValueOnce({}) // batchUpdate for data validation

    const sheets = createGoogleSheetsService(client)
    await sheets.clearDataRows('sheet-1', [
      {
        name: 'Violações',
        headers: ['ViolationId', 'Solução'],
        validations: [{ columnHeader: 'Solução', options: ['A', 'B'] }],
      },
    ])

    const batchCalls = client.request.mock.calls.filter(([path]) => String(path).includes(':batchUpdate'))
    expect(batchCalls).toHaveLength(1)
    const body = JSON.parse(batchCalls[0][1].body)
    expect(body.requests).toEqual([
      expect.objectContaining({ updateSheetProperties: expect.any(Object) }),
      expect.objectContaining({ setDataValidation: expect.any(Object) }),
    ])
    expect(body.requests[0].updateSheetProperties.properties.gridProperties.rowCount).toBe(2)
  })

  it('propaga falha ao reaplicar dropdowns durante a limpeza', async () => {
    const client = fakeClient()
    client.request
      .mockResolvedValueOnce(metadata([{ title: 'Violações', rowCount: 1 }]))
      .mockRejectedValueOnce(new Error('Dropdown clear failed'))

    const sheets = createGoogleSheetsService(client)
    await expect(sheets.clearDataRows('sheet-1', [{
      name: 'Violações',
      headers: ['ViolationId', 'Solução'],
      validations: [{ columnHeader: 'Solução', options: ['Procedente'] }],
    }])).rejects.toThrow('Dropdown clear failed')
  })

  it('cita o título de aba com acentos nos intervalos de cabeçalho', async () => {
    const client = fakeClient()
    client.request
      .mockResolvedValueOnce({
        spreadsheetId: 'sheet-1',
        properties: { title: 'sac-addon-sheet' },
        sheets: [{ properties: { sheetId: 0, title: 'Violações', gridProperties: { rowCount: 1000, columnCount: 26 } } }],
      })
      .mockResolvedValueOnce({ values: [] })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})

    const sheets = createGoogleSheetsService(client)
    await sheets.ensureWorksheet('sheet-1', { name: 'Violações', headers: ['ViolationId', 'Status'] })

    const urls = client.request.mock.calls.map((call) => String(call[0]))
    expect(urls.some((url) => url.includes(encodeURIComponent("'Violações'!A1:B1")))).toBe(true)
  })

  it('cita o título de aba com acentos no append', async () => {
    const client = fakeClient()
    client.request.mockResolvedValueOnce({ updates: { updatedRows: 1 } })
    const sheets = createGoogleSheetsService(client)

    await sheets.appendRows('sheet-1', 'Violações', [['123']])

    expect(client.request).toHaveBeenCalledWith(
      expect.stringContaining(`${encodeURIComponent("'Violações'")}:append`),
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('cita o título na leitura de todas as linhas', async () => {
    const client = fakeClient()
    client.request.mockResolvedValueOnce({ values: [['EventId'], ['event-1']] })
    const sheets = createGoogleSheetsService(client)

    expect(await sheets.readRows('sheet-1', 'Jammers')).toEqual([['EventId'], ['event-1']])
    expect(client.request).toHaveBeenCalledWith(
      expect.stringContaining(`/values/${encodeURIComponent("'Jammers'")}?majorDimension=ROWS`),
    )
  })

  it('cria planilha pela Sheets API com abas explícitas', async () => {
    const client = fakeClient()
    client.request.mockResolvedValueOnce({ spreadsheetId: 'new-id', properties: { title: 'sac-addon-sheet' } })
    const sheets = createGoogleSheetsService(client)

    const result = await sheets.createSpreadsheet('sac-addon-sheet', [
      { title: 'Violações', columnCount: 3 },
      { title: 'Jammers', columnCount: 4 },
    ])

    expect(result).toEqual({ spreadsheetId: 'new-id', title: 'sac-addon-sheet' })
    const body = JSON.parse(client.request.mock.calls[0][1].body)
    expect(body.sheets).toHaveLength(2)
    expect(body.sheets.map((s: { properties: { title: string } }) => s.properties.title)).toEqual(['Violações', 'Jammers'])
  })

  it('aplica validação de dropdown quando configurada em ensureWorksheet', async () => {
    const client = fakeClient()
    client.request
      .mockResolvedValueOnce({
        spreadsheetId: 'sheet-1',
        properties: { title: 'sac-addon-sheet' },
        sheets: [{ properties: { sheetId: 42, title: 'Jammers', gridProperties: { rowCount: 1000, columnCount: 26 } } }],
      })
      .mockResolvedValueOnce({ values: [] })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})

    const sheets = createGoogleSheetsService(client)
    await sheets.ensureWorksheet('sheet-1', {
      name: 'Jammers',
      headers: ['EventId', 'Procedência'],
      validations: [
        {
          columnHeader: 'Procedência',
          options: ['Não procedente', 'Procedente', 'Inconclusiva'],
        },
      ],
    })

    const batchCalls = client.request.mock.calls.filter(([path]) => String(path).includes(':batchUpdate'))
    expect(batchCalls).toHaveLength(1)
    const body = JSON.parse(batchCalls[0][1].body)
    expect(body.requests).toEqual([
      {
        setDataValidation: {
          range: {
            sheetId: 42,
            startRowIndex: 1,
            startColumnIndex: 1,
            endColumnIndex: 2,
          },
          rule: {
            condition: {
              type: 'ONE_OF_LIST',
              values: [
                { userEnteredValue: 'Não procedente' },
                { userEnteredValue: 'Procedente' },
                { userEnteredValue: 'Inconclusiva' },
              ],
            },
            strict: false,
            showCustomUi: true,
          },
        },
      },
    ])
  })

  it('rejeita configuração de dropdown para uma coluna inexistente', async () => {
    const client = fakeClient()
    client.request
      .mockResolvedValueOnce(metadata([{ title: 'Jammers' }]))
      .mockResolvedValueOnce({ values: [] })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})

    const sheets = createGoogleSheetsService(client)
    await expect(sheets.ensureWorksheet('sheet-1', {
      name: 'Jammers',
      headers: ['EventId'],
      validations: [{ columnHeader: 'Procedência', options: ['Procedente'] }],
    })).rejects.toThrow('A coluna de validação "Procedência" não existe na aba "Jammers".')
  })
})
