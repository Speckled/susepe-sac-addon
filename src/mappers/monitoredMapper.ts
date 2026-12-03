import type { MonitoredSheetRow } from '../types/addon'

export interface MonitoredData {
  keysOrderDefinitionArray: string[]
  offendersInfo: unknown[][]
  locationsDictionary: Record<string, { location_name: string }>
  profilesDictionary: Record<string, string>
}

export function mapMonitored(data: MonitoredData, statuses: ReadonlyMap<string, string>): MonitoredSheetRow[] {
  const required = ['offender_id', 'name', 'infopen_code', 'locationId', 'profileId', 'offender_is_victim', 'offender_device']
  if (!Array.isArray(data?.offendersInfo) || !Array.isArray(data.keysOrderDefinitionArray) ||
      required.some(key => !data.keysOrderDefinitionArray.includes(key))) {
    throw new Error('A resposta do SAC24 não contém o esquema esperado de monitorados.')
  }
  return data.offendersInfo.map(row => {
    if (!Array.isArray(row)) throw new Error('Registro de monitorado inválido.')
    const get = (key: string) => row[data.keysOrderDefinitionArray.indexOf(key)]
    const text = (key: string) => String(get(key) ?? '').trim()
    const id = text('offender_id')
    if (!id) throw new Error('Monitorado sem identificador.')
    const device = text('offender_device')
    const victim = get('offender_is_victim')
    return {
      'Id Monitorado': id,
      Nome: text('name'),
      Infopen: text('infopen_code'),
      Estabelecimento: data.locationsDictionary?.[text('locationId')]?.location_name ?? text('locationId'),
      Perfil: data.profilesDictionary?.[text('profileId')] ?? text('profileId'),
      'Vítima': victim === true || victim === 1 || victim === '1' || victim === 'true' ? 'Sim' : 'Não',
      Dispositivo: device,
      'Status do Dispositivo': device ? statuses.get(device) ?? 'Não encontrado' : 'Sem dispositivo',
    }
  })
}
