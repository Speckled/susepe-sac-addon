import { expect, it } from 'vitest'
import { mapMonitored, type MonitoredData } from './monitoredMapper'

const data: MonitoredData = {
  keysOrderDefinitionArray: ['name', 'offender_id', 'offender_device', 'infopen_code', 'locationId', 'profileId', 'offender_is_victim'],
  offendersInfo: [
    ['Teste', 1, '00123', '00045', 7, 3, true],
    ['Sem aparelho', 2, null, null, 7, 3, false],
    ['Não localizado', 3, '999', null, 8, 4, false],
  ],
  locationsDictionary: { '7': { location_name: 'Estabelecimento' } },
  profilesDictionary: { '3': 'Perfil de teste' },
}

it('usa o esquema e o serial textual para enriquecer todos os cadastros', () => {
  const rows = mapMonitored(data, new Map([['00123', 'Inspeção']]))
  expect(rows[0]).toEqual({
    'Id Monitorado': '1', Nome: 'Teste', Infopen: '00045', Estabelecimento: 'Estabelecimento',
    Perfil: 'Perfil de teste', 'Vítima': 'Sim', Dispositivo: '00123', 'Status do Dispositivo': 'Inspeção',
  })
  expect(rows[1]!['Status do Dispositivo']).toBe('Sem dispositivo')
  expect(rows[2]!['Status do Dispositivo']).toBe('Não encontrado')
  expect(rows[2]!.Estabelecimento).toBe('8')
})

it('rejeita mudança de esquema em vez de gravar uma lista incorreta', () => {
  expect(() => mapMonitored({ ...data, keysOrderDefinitionArray: ['name'] }, new Map())).toThrow(/esquema/)
})
