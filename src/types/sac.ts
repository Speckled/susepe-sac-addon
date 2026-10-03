export type SacEndpoint = 'createFetchTask' | 'createAjaxTask'

export interface SacPageSettings {
  institutionId: string
  hideOffenderPersonalInfo: boolean
  violationsTypeList?: Array<{
    violation_type_id: number
    violation_type_description: string
    level: number
  }>
}

export interface SacViolationResponseData {
  dictionary: {
    locations: Record<string, SacLocationDto>
    violationTypes: Record<string, SacViolationTypeDto>
    offenders: Record<string, SacOffenderDto>
  }
  violationsKeysOrderDefinitionArray: string[]
  data: unknown[][]
}

export interface SacViolationResponse {
  ret?: SacViolationResponseData
}

export interface SacLocationDto {
  location_id?: number
  id_location?: number
  location_name?: string
  location_full_name?: string
  region?: string
}

export interface SacViolationTypeDto {
  violation_type_id?: number
  violation_type_full_name?: string
  violation_type_abbr?: string
  violation_type_desc?: string
}

export interface SacOffenderDto {
  offender_id?: string
  id?: string
  name?: string
  offender_prontuary?: string
  national_code?: string
  nationalCode?: string
  infopen_code?: string
  prontuaryCode?: string
  locationId?: string
  profileId?: number
}

export type SuspiciousHandleStatus = 'SUBSTANTIATED' | 'UNSUBSTANTIATED' | 'INCONCLUSIVE'

export interface SacSuspiciousEvent {
  eventId: string
  offenderId: number
  category: string
  score: string
  details?: string
  initDate: string
  endDate: string | null
  locationId: number | null
  handleDate: string | null
  handleDescription: string
  handleStatus: string
  userHandlerId: number | null
}

export interface SacSuspiciousResponseData {
  offendersDictionary: Record<string, SacOffenderDto>
  usersDictionary: Record<string, { name?: string }>
  locationsDictionary?: Record<string, SacLocationDto>
  strangerThings: SacSuspiciousEvent[]
}

export interface SacSuspiciousResponse {
  ret?: {
    err: unknown
    data: SacSuspiciousResponseData
  }
}

export interface SacExtractResult {
  rows: unknown[][]
  schema: string[]
  dictionaries: SacViolationResponseData['dictionary']
}

export interface SacExtractError {
  kind: 'session-expired' | 'network' | 'parse' | 'timeout' | 'unauthorized'
  message: string
}
