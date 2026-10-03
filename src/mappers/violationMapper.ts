import type {
  SacExtractResult,
  SacLocationDto,
  SacOffenderDto,
  SacViolationTypeDto,
} from '../types/sac'
import { durationBetween, normalizeSacDate } from '../utils/dates'
import type { ViolationSheetRow } from '../types/addon'

export function mapViolations(result: SacExtractResult): ViolationSheetRow[] {
  const schema = buildSchemaMap(result.schema)
  const rows: ViolationSheetRow[] = []

  for (const raw of result.rows) {
    const cells = Array.isArray(raw) ? raw.map((cell) => (cell === null || cell === undefined ? '' : String(cell))) : []
    const get = (key: string) => {
      const index = schema.get(key)
      return index !== undefined && index < cells.length ? cells[index] : ''
    }

    const violationId = get('id_violacao')
    const offenderId = get('id_monitorado')
    if (!violationId || !offenderId) continue

    const locationId = get('location_id')
    const violationTypeId = get('violation_pos_type_id')
    const offender = result.dictionaries.offenders[offenderId]
    const location = result.dictionaries.locations[locationId]
    const violationType = result.dictionaries.violationTypes[violationTypeId]

    const initialDate = normalizeSacDate(get('date_init_violation'))
    const endDateRaw = normalizeSacDate(get('date_violation_end'))
    const endDate = endDateRaw && endDateRaw > initialDate ? endDateRaw : ''

    rows.push({
      ViolationId: violationId,
      OffenderId: offenderId,
      OffenderName: offenderName(offender),
      InfopenCode: infopenCode(offender),
      EstablishmentId: locationId,
      EstablishmentName: locationName(location),
      InitialDate: initialDate,
      EndDate: endDate,
      Duration: endDate ? durationBetween(initialDate, endDate) : '',
      Status: get('justifications_status'),
      DeviceStatus: get('device_status'),
      ViolationTypeId: violationTypeId,
      ViolationType: violationTypeName(violationType),
      Justification: '',
      Description: '',
      ErrorMessage: '',
    })
  }

  return rows
}

function buildSchemaMap(schema: string[]): Map<string, number> {
  const map = new Map<string, number>()
  for (let i = 0; i < schema.length; i++) {
    if (!map.has(schema[i])) {
      map.set(schema[i], i)
    }
  }
  return map
}

function offenderName(offender?: SacOffenderDto): string {
  return offender?.name ?? ''
}

function infopenCode(offender?: SacOffenderDto): string {
  return offender?.offender_prontuary ?? offender?.prontuaryCode ?? offender?.infopen_code ?? ''
}

function locationName(location?: SacLocationDto): string {
  return location?.location_name ?? location?.location_full_name ?? ''
}

function violationTypeName(type?: SacViolationTypeDto): string {
  return type?.violation_type_full_name ?? ''
}
