export interface GoogleProfile {
  email: string
  name: string
}

export type AsyncStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface AccountState {
  status: AsyncStatus
  profile: GoogleProfile | null
  error: string | null
}

export type SacSessionStatus = 'idle' | 'checking' | 'authenticated' | 'unauthenticated' | 'expired'

export interface SacSessionState {
  status: SacSessionStatus
  tabTitle: string | null
  checkedAt: string | null
}

export interface SpreadsheetState {
  status: AsyncStatus
  id: string | null
  name: string
  error: string | null
}

export type OperationId = 'violations' | 'suspicious' | 'violationsResolution' | 'suspiciousResolution' | 'monitored'
export type MockScenario = 'success' | 'empty' | 'session-expired' | 'partial-failure'
export type OperationStatus = 'idle' | 'running' | 'success' | 'empty' | 'error'

export interface DateRangeFilters {
  startDate: string
  endDate: string
}

export type SuspiciousCategory = 'noGpsMovement' | 'metal' | 'jamming'
export type SuspiciousHandledStatus = boolean | null

export interface SuspiciousFilters extends DateRangeFilters {
  regions: readonly string[]
  locationIds: readonly string[]
  categories: readonly SuspiciousCategory[]
  handledStatus: SuspiciousHandledStatus
}

export type ViolationTypeValue =
  | 'violationsLVL2'
  | 'violationsLVL3'
  | '403'
  | '402'
  | '401'
  | '244'
  | '102'
  | '131'
  | '400'
  | '128'
  | '138'
  | '107'
  | '201'
  | '105'
  | '133'
  | '101'

export type ViolationHistoryType =
  | 'allViolations'
  | 'withoutNotifications'
  | 'withoutJustifications'
  | 'openWithoutNotifications'
  | 'closedWithoutNotification'
  | 'openWithNotifications'
  | 'allPending'
  | 'justifiedAndNotNotified'
  | 'notifiedAndNotJustified'
  | 'openAndNotJustified'
  | 'closedAndNotJustified'
  | 'onlyOpen'
  | 'onlyClosed'
  | 'justificationStatus|Em análise'
  | 'justificationStatus|Não procedente'
  | 'justificationStatus|Não procedente Resolução 412'
  | 'justificationStatus|Procedente'
  | 'justificationStatus|Efeito reflexão'

export interface ViolationFilters extends DateRangeFilters {
  regions: readonly string[]
  locationIds: readonly string[]
  violationTypes: readonly ViolationTypeValue[]
  historyType: ViolationHistoryType
  minDurationSeconds: number | null
  maxDurationSeconds: number | null
}

export type ViolationResolutionAction = 'justifyAndNotify' | 'justifyOnly' | 'notifyOnly'

export interface ViolationResolutionFilters {
  action: ViolationResolutionAction
}

export type SuspiciousResolutionFilters = Record<string, never>

export interface OperationFiltersById {
  monitored: Record<string, never>
  violations: ViolationFilters
  suspicious: SuspiciousFilters
  violationsResolution: ViolationResolutionFilters
  suspiciousResolution: SuspiciousResolutionFilters
}

export interface OperationProgress {
  percent: number
  label: string
  detail: string
}

export interface OperationSummary {
  found: number
  valid: number
  skipped: number
  appended: number
  failed: number
  error?: string
}

export interface OperationState<T extends OperationId = OperationId> {
  id: T
  status: OperationStatus
  scenario: MockScenario
  filters: OperationFiltersById[T]
  progress: OperationProgress | null
  summary: OperationSummary | null
  error: string | null
}

export type OperationsState = {
  [K in OperationId]: OperationState<K>
}

export type OperationRequest = {
  [K in OperationId]: {
    operation: K
    filters: OperationFiltersById[K]
  }
}[OperationId]

export const violationHeaders = [
  'ViolationId',
  'OffenderId',
  'OffenderName',
  'InfopenCode',
  'EstablishmentId',
  'EstablishmentName',
  'InitialDate',
  'EndDate',
  'Duration',
  'Status',
  'DeviceStatus',
  'ViolationTypeId',
  'ViolationType',
  'Solução',
  'Descrição',
  'Message',
] as const

export type ViolationHeader = (typeof violationHeaders)[number]
export type ViolationSheetRow = Record<ViolationHeader, string>

export const suspiciousHeaders = [
  'EventId',
  'OffenderId',
  'OffenderName',
  'InfopenCode',
  'EstablishmentId',
  'EstablishmentName',
  'Region',
  'Category',
  'Score',
  'Details',
  'InitialDate',
  'EndDate',
  'Duration',
  'HandleDate',
  'HandleStatus',
  'HandleDescription',
  'UserHandlerId',
  'UserHandlerName',
  'Procedência',
  'Justificativa',
  'Message',
] as const

export type SuspiciousHeader = (typeof suspiciousHeaders)[number]
export type SuspiciousSheetRow = Record<SuspiciousHeader, string>

export const activeViolationsSheetName = 'Violações'
export const activeSuspiciousSheetName = 'Jammers'

export const monitoredHeaders = ['Id Monitorado', 'Nome', 'Infopen', 'Estabelecimento', 'Perfil', 'Vítima', 'Dispositivo', 'Status do Dispositivo'] as const
export type MonitoredSheetRow = Record<(typeof monitoredHeaders)[number], string>

export interface SacExecutionError {
  kind: 'session-expired' | 'network' | 'spreadsheet' | 'forbidden' | 'unexpected'
  message: string
}
