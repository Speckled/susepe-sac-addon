import type { SacOffenderDto, SacLocationDto, SacSuspiciousEvent } from '../types/sac'
import { durationBetween, normalizeSacDate } from '../utils/dates'
import type { SuspiciousSheetRow } from '../types/addon'

export function mapSuspiciousEvents(
  events: SacSuspiciousEvent[],
  offenders: Record<string, SacOffenderDto>,
  locations: Record<string, SacLocationDto>,
  users: Record<string, { name?: string }>,
): SuspiciousSheetRow[] {
  return events.map((event) => {
    const offender = offenders[String(event.offenderId)]
    const location = event.locationId != null ? locations[String(event.locationId)] : undefined
    const handler = event.userHandlerId != null ? users[String(event.userHandlerId)] : undefined
    const initialDate = normalizeSacDate(event.initDate)
    const endDate = normalizeSacDate(event.endDate)

    return {
      EventId: String(event.eventId),
      OffenderId: String(event.offenderId),
      OffenderName: offender?.name ?? '',
      InfopenCode: offender?.offender_prontuary ?? offender?.prontuaryCode ?? offender?.infopen_code ?? '',
      EstablishmentId: event.locationId != null ? String(event.locationId) : '',
      EstablishmentName: location?.location_name ?? location?.location_full_name ?? '',
      Region: location?.region ?? '',
      Category: event.category,
      Score: event.score,
      Details: event.details ?? '',
      InitialDate: initialDate,
      EndDate: endDate,
      Duration: endDate ? durationBetween(initialDate, endDate) : '',
      HandleDate: normalizeSacDate(event.handleDate),
      HandleStatus: event.handleStatus,
      HandleDescription: event.handleDescription,
      UserHandlerId: event.userHandlerId != null ? String(event.userHandlerId) : '',
      UserHandlerName: handler?.name ?? '',
      Procedência: '',
      Justificativa: '',
      Message: '',
    }
  })
}
