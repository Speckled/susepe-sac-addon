import type { GoogleAuthService, OperationContext, OperationService } from '../services/contracts'
import type {
  OperationProgress,
  OperationRequest,
  OperationSummary,
  SuspiciousFilters,
  ViolationFilters,
} from '../types/addon'
import {
  violationsWorksheetConfig,
  suspiciousWorksheetConfig,
  monitoredWorksheetConfig,
} from '../constants/managedWorksheets'
import { createGoogleApiClient } from './googleApi'
import { createGoogleSheetsService } from './googleSheetsService'
import { createSacExtractionService } from './sacExtractionService'
import { mapViolations } from '../mappers/violationMapper'
import { mapSuspiciousEvents } from '../mappers/suspiciousMapper'
import { mapMonitored } from '../mappers/monitoredMapper'
import { toSacTimestamp, daysBetween } from '../utils/dates'
import { chunk } from '../utils/batch'
import { locationOptions } from '../constants/operationOptions'
import { createChromeResolutionJournal } from './resolutionJournal'
import { createSacResolutionService } from './sacResolutionService'
import { executeSuspiciousResolution, executeViolationsResolution, type ResolutionDeps } from './resolutionService'

const BATCH_SIZE = 500

const violationTypeLevels: Record<string, number> = {
  violationsLVL2: 2,
  violationsLVL3: 3,
}

export function createChromeOperationService(auth: GoogleAuthService): OperationService {
  const extraction = createSacExtractionService()

  return {
    async execute(
      context: OperationContext,
      request: OperationRequest,
      _scenario: string,
      onProgress: (progress: OperationProgress) => void,
    ): Promise<OperationSummary> {
      const spreadsheetId = context.spreadsheet.id
      if (!spreadsheetId) {
        throw operationError('spreadsheet', 'Planilha de destino não está conectada.')
      }

      onProgress({ percent: 10, label: 'Preparando', detail: 'Verificando acesso e parâmetros.' })

      const api = createGoogleApiClient(
        () => auth.getAccessToken({ interactive: false }),
        (delayMs) => onProgress({
          percent: 70,
          label: 'Aguardando limite do Google',
          detail: `Nova tentativa do mesmo lote em ${Math.ceil(delayMs / 1000)} segundos.`,
        }),
      )
      const sheets = createGoogleSheetsService(api)

      if (request.operation === 'violations') {
        return executeViolations(request.filters, spreadsheetId, extraction, sheets, onProgress)
      }

      if (request.operation === 'suspicious') {
        return executeSuspicious(request.filters, spreadsheetId, extraction, sheets, onProgress)
      }

      if (request.operation === 'monitored') {
        onProgress({ percent: 15, label: 'Extraindo', detail: 'Lendo monitorados do SAC24.' })
        const { data, statuses } = await extraction.extractMonitored((batch, batches) => {
          onProgress({ percent: 20 + Math.floor(40 * batch / batches), label: 'Lendo dispositivos', detail: `Lote ${batch} de ${batches} dos dispositivos associados.` })
        })
        const rows = mapMonitored(data, statuses)
        const unique = dedupeById(rows, row => row['Id Monitorado'])
        onProgress({ percent: 65, label: 'Preparando', detail: 'Preparando a aba Monitorados.' })
        const prep = await sheets.ensureWorksheet(spreadsheetId, monitoredWorksheetConfig)
        if (!prep.reset) await sheets.clearDataRows(spreadsheetId, [monitoredWorksheetConfig], prep.metadata)
        const sync = await appendInBatches(sheets, spreadsheetId, monitoredWorksheetConfig.name,
          unique.map(row => monitoredWorksheetConfig.headers.map(header => row[header])), onProgress)
        return { found: data.offendersInfo.length, valid: rows.length, skipped: rows.length - unique.length, ...sync }
      }

      const resolution: ResolutionDeps = {
        sheets,
        writes: createSacResolutionService(),
        journal: createChromeResolutionJournal(),
        sleep: (delayMs) => new Promise((resolve) => setTimeout(resolve, delayMs)),
      }

      if (request.operation === 'violationsResolution') {
        return executeViolationsResolution(spreadsheetId, request.filters, resolution, onProgress)
      }

      return executeSuspiciousResolution(spreadsheetId, request.filters, resolution, onProgress)
    },
  }
}

async function executeViolations(
  filters: ViolationFilters,
  spreadsheetId: string,
  extraction: ReturnType<typeof createSacExtractionService>,
  sheets: ReturnType<typeof createGoogleSheetsService>,
  onProgress: (progress: OperationProgress) => void,
): Promise<OperationSummary> {
  validateDateRange(filters)
  validateDurationRange(filters)

  onProgress({ percent: 20, label: 'Preparando', detail: `Verificando e limpando a aba ${violationsWorksheetConfig.name}.` })
  const prep = await sheets.ensureWorksheet(spreadsheetId, violationsWorksheetConfig)
  if (!prep.reset) {
    await sheets.clearDataRows(spreadsheetId, [violationsWorksheetConfig], prep.metadata)
  }

  onProgress({ percent: 30, label: 'Extraindo', detail: 'Lendo violações do SAC24.' })

  const body = buildViolationRequestBody(filters)
  const result = await extraction.extractViolations(body)

  onProgress({ percent: 55, label: 'Normalizando', detail: 'Mapeando e validando registros.' })
  const rows = mapViolations(result)
  const unique = dedupeById(rows, (row) => row.ViolationId)

  onProgress({ percent: 70, label: 'Sincronizando', detail: `Substituindo o conteúdo de ${violationsWorksheetConfig.name}.` })
  const sync = await appendInBatches(
    sheets,
    spreadsheetId,
    violationsWorksheetConfig.name,
    unique.map((row) => violationsWorksheetConfig.headers.map((header) => row[header])),
    onProgress,
  )

  return { found: result.rows.length, valid: rows.length, skipped: rows.length - unique.length, ...sync }
}

async function executeSuspicious(
  filters: SuspiciousFilters,
  spreadsheetId: string,
  extraction: ReturnType<typeof createSacExtractionService>,
  sheets: ReturnType<typeof createGoogleSheetsService>,
  onProgress: (progress: OperationProgress) => void,
): Promise<OperationSummary> {
  validateDateRange(filters)

  onProgress({ percent: 20, label: 'Preparando', detail: `Verificando e limpando a aba ${suspiciousWorksheetConfig.name}.` })
  const prep = await sheets.ensureWorksheet(spreadsheetId, suspiciousWorksheetConfig)
  if (!prep.reset) {
    await sheets.clearDataRows(spreadsheetId, [suspiciousWorksheetConfig], prep.metadata)
  }

  onProgress({ percent: 30, label: 'Extraindo', detail: 'Lendo situações suspeitas do SAC24.' })

  const body = buildSuspiciousRequestBody(filters)
  const response = await extraction.extractSuspicious(body)

  onProgress({ percent: 55, label: 'Normalizando', detail: 'Mapeando e validando registros.' })

  const locations = Object.fromEntries(locationOptions.map((location) => [location.value, {
    location_name: location.label,
    region: location.region,
    ...response.locations[location.value],
  }]))
  const rows = mapSuspiciousEvents(response.events, response.offenders, { ...response.locations, ...locations }, response.users)
  const unique = dedupeById(rows, (row) => row.EventId)

  onProgress({ percent: 70, label: 'Sincronizando', detail: `Substituindo o conteúdo de ${suspiciousWorksheetConfig.name}.` })
  const sync = await appendInBatches(
    sheets,
    spreadsheetId,
    suspiciousWorksheetConfig.name,
    unique.map((row) => suspiciousWorksheetConfig.headers.map((header) => row[header])),
    onProgress,
  )

  return { found: response.events.length, valid: rows.length, skipped: rows.length - unique.length, ...sync }
}

function buildViolationRequestBody(filters: ViolationFilters): Record<string, unknown> {
  const body: Record<string, unknown> = {
    hideOffenderPersonalInfo: false,
    searchEntity: 'institution',
    institutionId: '2',
    searchType: 'interval',
    dateType: 'initial',
    dateInit: toSacTimestamp(filters.startDate, false),
    dateEnd: toSacTimestamp(filters.endDate, true),
  }

  if (filters.regions.length > 0) {
    body.regionsList = filters.regions.map(toSacRegionValue)
  }
  if (filters.locationIds.length > 0) {
    body.locationId = filters.locationIds.map(Number)
  }

  const alarmTypes = resolveViolationTypes(filters.violationTypes)
  if (alarmTypes.length > 0) {
    body.violationAlarmTypes = alarmTypes
  }

  body.pendingStatus = filters.historyType
  if (filters.historyType.startsWith('justificationStatus|')) {
    body.currentJustificationOnly = 'V'
  }

  if (filters.minDurationSeconds !== null || filters.maxDurationSeconds !== null) {
    const params: { minSeconds?: number; maxSeconds?: number } = {}
    if (filters.minDurationSeconds !== null) {
      params.minSeconds = filters.minDurationSeconds
    }
    if (filters.maxDurationSeconds !== null) {
      params.maxSeconds = filters.maxDurationSeconds
    }
    body.violationDurationParams = params
  }

  return body
}

function buildSuspiciousRequestBody(filters: SuspiciousFilters): Record<string, unknown> {
  const body: Record<string, unknown> = {
    initDate: toSacTimestamp(filters.startDate, false),
    endDate: toSacTimestamp(filters.endDate, true),
  }

  if (filters.handledStatus !== null) {
    body.strangerThingsHandledEvents = filters.handledStatus
  }
  if (filters.regions.length > 0) {
    body.regions = filters.regions
  }
  if (filters.locationIds.length > 0) {
    body.locationsIds = filters.locationIds
    body.locationsNames = filters.locationIds.map(
      (id) => locationOptions.find((location) => location.value === id)?.label ?? '',
    )
  }
  if (filters.categories.length > 0) {
    body.categories = filters.categories
  }

  return body
}

function toSacRegionValue(region: string): string {
  return region.replace(/[^\x00-\x7F]/gu, (character) => `&#${character.codePointAt(0)};`)
}

function resolveViolationTypes(types: readonly string[]): number[] {
  const ids = new Set<number>()
  const knownTypes = [
    { value: '102', level: 2 },
    { value: '107', level: 2 },
    { value: '403', level: 2 },
    { value: '138', level: 2 },
    { value: '133', level: 2 },
    { value: '201', level: 3 },
    { value: '244', level: 3 },
    { value: '128', level: 3 },
    { value: '400', level: 3 },
    { value: '105', level: 3 },
    { value: '131', level: 3 },
    { value: '402', level: 3 },
    { value: '401', level: 3 },
    { value: '101', level: 3 },
  ]

  for (const type of types) {
    if (type in violationTypeLevels) {
      const level = violationTypeLevels[type]
      for (const option of knownTypes) {
        if (option.level === level) {
          ids.add(Number(option.value))
        }
      }
    } else {
      ids.add(Number(type))
    }
  }
  return [...ids]
}

function validateDateRange(range: { startDate: string; endDate: string }): void {
  if (!range.startDate || !range.endDate) {
    throw operationError('unexpected', 'Informe a data inicial e a data final.')
  }
  if (range.startDate > range.endDate) {
    throw operationError('unexpected', 'A data inicial não pode ser maior que a data final.')
  }
  if (daysBetween(range.startDate, range.endDate) > 90) {
    throw operationError('unexpected', 'O intervalo de busca no SAC24 não pode ultrapassar 90 dias.')
  }
}

function validateDurationRange(filters: { minDurationSeconds: number | null; maxDurationSeconds: number | null }): void {
  if (
    filters.minDurationSeconds !== null &&
    filters.maxDurationSeconds !== null &&
    filters.minDurationSeconds > filters.maxDurationSeconds
  ) {
    throw operationError('unexpected', 'A duração mínima não pode ser maior que a duração máxima.')
  }
}

function dedupeById<T>(rows: readonly T[], idOf: (row: T) => string): T[] {
  const seen = new Set<string>()
  const unique: T[] = []
  for (const row of rows) {
    const id = idOf(row)
    if (seen.has(id)) continue
    seen.add(id)
    unique.push(row)
  }
  return unique
}

async function appendInBatches(
  sheets: ReturnType<typeof createGoogleSheetsService>,
  spreadsheetId: string,
  worksheetName: string,
  rows: string[][],
  onProgress: (progress: OperationProgress) => void,
): Promise<Pick<OperationSummary, 'appended' | 'failed' | 'error'>> {
  let appended = 0
  const batches = chunk(rows, BATCH_SIZE)
  for (const batch of batches) {
    try {
      appended += await sheets.appendRows(spreadsheetId, worksheetName, batch)
      onProgress({
        percent: 70 + Math.floor(29 * appended / rows.length),
        label: 'Sincronizando',
        detail: `${appended} de ${rows.length} registros adicionados.`,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Falha ao gravar na planilha.'
      return {
        appended,
        failed: rows.length - appended,
        error: `${message} Sincronização interrompida; execute novamente para conferir os IDs e retomar os registros pendentes.`,
      }
    }
  }
  return { appended, failed: rows.length - appended }
}

function operationError(
  kind: 'session-expired' | 'network' | 'spreadsheet' | 'forbidden' | 'unexpected',
  message: string,
): Error {
  const error = new Error(message) as Error & { kind: typeof kind }
  error.kind = kind
  return error
}
