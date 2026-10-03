import type { OperationProgress, OperationSummary, SuspiciousResolutionFilters, ViolationResolutionFilters } from '../types/addon'
import {
  activeSuspiciousSheetName,
  activeViolationsSheetName,
  suspiciousHeaders,
  violationHeaders,
} from '../types/addon'
import type { SuspiciousHandleStatus } from '../types/sac'
import { toSacTimestamp } from '../utils/dates'
import type { GoogleSheetsService } from './googleSheetsService'
import { a1Range } from './googleSheetsService'
import type { ResolutionJournal } from './resolutionJournal'
import type { SacResolutionService } from './sacResolutionService'

export interface ResolutionDeps {
  sheets: Pick<GoogleSheetsService, 'ensureWorksheet' | 'readRows' | 'updateValues'>
  writes: SacResolutionService
  journal: ResolutionJournal
}

const HANDLE_STATUS_VALUES: ReadonlySet<string> = new Set(['SUBSTANTIATED', 'UNSUBSTANTIATED', 'INCONCLUSIVE'])

type ViolationQueueEntry =
  | { kind: 'empty'; index: number }
  | { kind: 'invalid'; index: number; reason: string }
  | { kind: 'valid'; index: number; violationId: string; justification: string; description: string; dateInit: string; dateEnd: string }

type SuspectQueueEntry =
  | { kind: 'empty'; index: number }
  | { kind: 'invalid'; index: number; reason: string }
  | { kind: 'valid'; index: number; eventId: string; status: SuspiciousHandleStatus; description: string }

export async function executeViolationsResolution(
  spreadsheetId: string,
  filters: ViolationResolutionFilters,
  deps: ResolutionDeps,
  onProgress: (progress: OperationProgress) => void,
): Promise<OperationSummary> {
  const { sheets, writes, journal } = deps
  const worksheet = activeViolationsSheetName

  onProgress({ percent: 10, label: 'Preparando', detail: 'Verificando a aba de resolução.' })
  await sheets.ensureWorksheet(spreadsheetId, { name: worksheet, headers: violationHeaders, idColumnIndex: 0 })

  onProgress({ percent: 30, label: 'Lendo fila', detail: 'Lendo os registros da fila de resolução.' })
  const rows = await sheets.readRows(spreadsheetId, worksheet)
  const entries = buildViolationEntries(rows.slice(1), filters)
  const valid = entries.filter(isValidViolation)
  const invalid = entries.filter((entry) => entry.kind === 'invalid').length

  onProgress({ percent: 40, label: 'Validando', detail: `${valid.length} válidas, ${invalid} inválidas.` })

  const errorColumn = errorColumnFor(entries)
  let skipped = 0
  let appended = 0
  let failed = 0
  let processed = 0

  for (const entry of valid) {
    const steps = buildViolationSteps(entry, filters.action, writes)
    const pending = []
    for (const step of steps) {
      if (!(await journal.isDone(journalKey(spreadsheetId, worksheet, entry.violationId, step.step), step.hash))) {
        pending.push(step)
      }
    }
    if (pending.length === 0) {
      skipped++
      continue
    }

    let succeeded = true
    for (const step of pending) {
      try {
        await step.run()
        await journal.markDone(journalKey(spreadsheetId, worksheet, entry.violationId, step.step), step.hash)
      } catch (error) {
        succeeded = false
        failed++
        errorColumn[entry.index] = resolutionMessage(error)
        break
      }
    }
    if (succeeded) appended++
    processed++
    onProgress({ percent: 50 + Math.floor(40 * processed / Math.max(1, valid.length)), label: 'Executando', detail: `${processed} de ${valid.length} resoluções processadas.` })
  }

  await writeViolationErrors(sheets, spreadsheetId, worksheet, errorColumn)

  onProgress({ percent: 100, label: 'Concluído', detail: 'Resolução finalizada.' })
  return buildSummary({ found: entriesForQueue(entries), valid: valid.length, skipped, appended, failed })
}

export async function executeSuspiciousResolution(
  spreadsheetId: string,
  _filters: SuspiciousResolutionFilters,
  deps: ResolutionDeps,
  onProgress: (progress: OperationProgress) => void,
): Promise<OperationSummary> {
  const { sheets, writes, journal } = deps
  const worksheet = activeSuspiciousSheetName

  onProgress({ percent: 10, label: 'Preparando', detail: 'Verificando a aba de resolução.' })
  await sheets.ensureWorksheet(spreadsheetId, { name: worksheet, headers: suspiciousHeaders, idColumnIndex: 0 })

  onProgress({ percent: 30, label: 'Lendo fila', detail: 'Lendo os registros da fila de resolução.' })
  const rows = await sheets.readRows(spreadsheetId, worksheet)
  const entries = buildSuspectEntries(rows.slice(1))
  const valid = entries.filter((entry): entry is Extract<SuspectQueueEntry, { kind: 'valid' }> => entry.kind === 'valid')
  const invalid = entries.filter((entry) => entry.kind === 'invalid').length

  onProgress({ percent: 40, label: 'Validando', detail: `${valid.length} válidas, ${invalid} inválidas.` })

  let skipped = 0
  let appended = 0
  let failed = 0
  let processed = 0
  const failedIds: string[] = []

  for (const entry of valid) {
    const hash = `${entry.status}|${entry.description}`
    const key = journalKey(spreadsheetId, worksheet, entry.eventId, 'handle')
    if (await journal.isDone(key, hash)) {
      skipped++
      continue
    }
    try {
      await writes.handleSuspicious(entry.eventId, entry.status, entry.description)
      await journal.markDone(key, hash)
      appended++
    } catch {
      failed++
      failedIds.push(entry.eventId)
    }
    processed++
    onProgress({ percent: 50 + Math.floor(40 * processed / Math.max(1, valid.length)), label: 'Executando', detail: `${processed} de ${valid.length} resoluções processadas.` })
  }

  onProgress({ percent: 100, label: 'Concluído', detail: 'Resolução finalizada.' })
  return buildSummary({ found: entriesForQueue(entries), valid: valid.length, skipped, appended, failed, failedIds })
}

function buildViolationEntries(dataRows: string[][], filters: ViolationResolutionFilters): ViolationQueueEntry[] {
  const idCol = 0
  const justificationCol = violationHeaders.indexOf('Justification')
  const descriptionCol = violationHeaders.indexOf('Description')
  const initialCol = violationHeaders.indexOf('InitialDate')
  const endCol = violationHeaders.indexOf('EndDate')

  return dataRows.map((row, index): ViolationQueueEntry => {
    const violationId = cell(row, idCol)
    const justification = cell(row, justificationCol)
    const description = cell(row, descriptionCol)

    if (row.every((value) => !value)) return { kind: 'empty', index }
    if (!violationId) return { kind: 'invalid', index, reason: 'ViolationId ausente' }
    if (filters.action !== 'notifyOnly' && !justification) return { kind: 'invalid', index, reason: 'Justificativa ausente' }
    if (!description) return { kind: 'invalid', index, reason: 'Descrição ausente' }

    return {
      kind: 'valid',
      index,
      violationId,
      justification,
      description,
      dateInit: writeDate(cell(row, initialCol)),
      dateEnd: writeDate(cell(row, endCol)),
    }
  })
}

function buildSuspectEntries(dataRows: string[][]): SuspectQueueEntry[] {
  const idCol = 0
  const statusCol = suspiciousHeaders.indexOf('HandleStatus')
  const descriptionCol = suspiciousHeaders.indexOf('HandleDescription')

  return dataRows.map((row, index): SuspectQueueEntry => {
    const eventId = cell(row, idCol)
    const status = cell(row, statusCol).toUpperCase()
    const description = cell(row, descriptionCol)

    if (row.every((value) => !value)) return { kind: 'empty', index }
    if (!eventId) return { kind: 'invalid', index, reason: 'EventId ausente' }
    if (!HANDLE_STATUS_VALUES.has(status)) return { kind: 'invalid', index, reason: `Status de tratamento inválido: ${status || '(vazio)'}` }

    return { kind: 'valid', index, eventId, status: status as SuspiciousHandleStatus, description }
  })
}

interface ViolationStep {
  step: string
  hash: string
  run: () => Promise<void>
}

function buildViolationSteps(entry: Extract<ViolationQueueEntry, { kind: 'valid' }>, action: ViolationResolutionFilters['action'], writes: SacResolutionService): ViolationStep[] {
  const steps: ViolationStep[] = []

  if (action !== 'notifyOnly') {
    steps.push({
      step: 'justify',
      hash: `justify:${entry.justification}|${entry.description}`,
      run: () =>
        writes.justifyViolations({
          violationIds: [entry.violationId],
          status: entry.justification,
          description: entry.description,
          dateInit: entry.dateInit,
          dateEnd: entry.dateEnd,
        }),
    })
  }

  if (action !== 'justifyOnly') {
    steps.push({
      step: 'notify',
      hash: `notify:${notificationText(entry)}|${entry.dateInit}|${entry.dateEnd}`,
      run: () =>
        writes.notifyViolations({
          violationIds: [entry.violationId],
          description: notificationText(entry),
          dateInit: entry.dateInit,
          dateEnd: entry.dateEnd,
        }),
    })
  }

  return steps
}

function notificationText(entry: Extract<ViolationQueueEntry, { kind: 'valid' }>): string {
  const parts: string[] = []
  if (entry.justification) parts.push(`Ocorrência ${entry.justification}`)
  if (entry.description) parts.push(entry.description)
  return parts.join('\n')
}

function isValidViolation(entry: ViolationQueueEntry): entry is Extract<ViolationQueueEntry, { kind: 'valid' }> {
  return entry.kind === 'valid'
}

function errorColumnFor(entries: ViolationQueueEntry[]): string[] {
  return entries.map((entry) => (entry.kind === 'invalid' ? entry.reason : ''))
}

function entriesForQueue(entries: Array<{ kind: string }>): number {
  return entries.filter((entry) => entry.kind !== 'empty').length
}

function journalKey(spreadsheetId: string, worksheet: string, recordId: string, step: string): string {
  return `${spreadsheetId}:${worksheet}:${recordId}:${step}`
}

function cell(row: string[], index: number): string {
  return index < row.length ? (row[index] ?? '').trim() : ''
}

function writeDate(value: string): string {
  const trimmed = value.trim()
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)) return trimmed
  return toSacTimestamp(new Date().toISOString().slice(0, 10), false)
}

function resolutionMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Falha ao executar a resolução.'
}

async function writeViolationErrors(
  sheets: ResolutionDeps['sheets'],
  spreadsheetId: string,
  worksheet: string,
  errors: string[],
): Promise<void> {
  const errorCol = violationHeaders.indexOf('ErrorMessage')
  const range = a1Range(worksheet, `${columnLetter(errorCol)}2:${columnLetter(errorCol)}${errors.length + 1}`)
  await sheets.updateValues(spreadsheetId, range, errors.map((message) => [message]))
}

function columnLetter(index: number): string {
  let result = ''
  let i = index
  while (i >= 0) {
    result = String.fromCharCode((i % 26) + 65) + result
    i = Math.floor(i / 26) - 1
  }
  return result
}

function buildSummary(input: { found: number; valid: number; skipped: number; appended: number; failed: number; failedIds?: string[] }): OperationSummary {
  const { found, valid, skipped, appended, failed, failedIds = [] } = input
  let error: string | undefined
  if (failed > 0) {
    const ids = failedIds.slice(0, 3).join(', ')
    error = failedIds.length > 0
      ? `${failed} resolução(ões) falhou(ram)${ids ? ` (${ids}${failedIds.length > 3 ? '...' : ''})` : ''}. Execute novamente para retomar.`
      : `${failed} resolução(ões) falhou(ram). Execute novamente para retomar.`
  } else if (valid === 0 && found > 0) {
    error = 'Nenhuma linha da fila contém instruções válidas de resolução.'
  }
  return { found, valid, skipped, appended, failed, error }
}
