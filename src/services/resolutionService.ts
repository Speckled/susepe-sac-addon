import type { OperationProgress, OperationSummary, SuspiciousResolutionFilters, ViolationResolutionFilters } from '../types/addon'
import type { SuspiciousHandleStatus } from '../types/sac'
import { toSacTimestamp } from '../utils/dates'
import { suspiciousStatusByLabel, violationSolutionOptions } from '../constants/operationOptions'
import { suspiciousWorksheetConfig, violationsWorksheetConfig } from '../constants/managedWorksheets'
import type { GoogleSheetsService } from './googleSheetsService'
import { a1Range, columnLetter } from './googleSheetsService'
import type { ResolutionJournal } from './resolutionJournal'
import type { SacResolutionService } from './sacResolutionService'

export interface ResolutionDeps {
  sheets: Pick<GoogleSheetsService, 'ensureWorksheet' | 'readRows' | 'updateValues'>
  writes: SacResolutionService
  journal: ResolutionJournal
  sleep: (delayMs: number) => Promise<void>
}

type ViolationQueueEntry =
  | { kind: 'blocked'; index: number; message: string }
  | { kind: 'empty'; index: number }
  | { kind: 'invalid'; index: number; reason: string }
  | { kind: 'valid'; index: number; violationId: string; offenderId: string; justification: string; description: string; dateInit: string; dateEnd: string }

type SuspectQueueEntry =
  | { kind: 'blocked'; index: number; message: string }
  | { kind: 'empty'; index: number }
  | { kind: 'invalid'; index: number; reason: string }
  | { kind: 'valid'; index: number; eventId: string; status: SuspiciousHandleStatus; description: string }

const validViolationSolutions = new Set<string>(violationSolutionOptions)

export async function executeViolationsResolution(
  spreadsheetId: string,
  filters: ViolationResolutionFilters,
  deps: ResolutionDeps,
  onProgress: (progress: OperationProgress) => void,
): Promise<OperationSummary> {
  const { sheets, writes, journal } = deps
  const worksheet = violationsWorksheetConfig.name
  const messageCol = violationsWorksheetConfig.headers.indexOf('Message')

  onProgress({ percent: 10, label: 'Preparando', detail: 'Verificando a aba de resolução.' })
  await sheets.ensureWorksheet(spreadsheetId, violationsWorksheetConfig)

  onProgress({ percent: 30, label: 'Lendo fila', detail: 'Lendo os registros da fila de resolução.' })
  const rows = await sheets.readRows(spreadsheetId, worksheet)
  const entries = buildViolationEntries(rows.slice(1), filters)
  const valid = entries.filter(isValidViolation)
  const invalid = entries.filter((entry) => entry.kind === 'invalid').length

  onProgress({ percent: 40, label: 'Validando', detail: `${valid.length} válidas, ${invalid} inválidas.` })

  let skipped = 0
  let appended = 0
  let failed = 0
  let timedOut = false
  let processed = 0
  const waitForNextRequest = createRequestThrottle(deps.sleep)

  for (const entry of entries) {
    if (entry.kind === 'blocked') {
      skipped++
      continue
    }
    if (entry.kind === 'empty') {
      continue
    }
    if (entry.kind === 'invalid') {
      await writeRowMessage(sheets, spreadsheetId, worksheet, messageCol, entry.index, entry.reason)
      continue
    }

    const steps = buildViolationSteps(entry, filters.action, writes)
    const pending: ViolationStep[] = []
    for (const step of steps) {
      if (!(await journal.isDone(journalKey(spreadsheetId, worksheet, entry.violationId, step.step), step.hash))) {
        pending.push(step)
      }
    }

    if (pending.length === 0) {
      await writeRowMessage(sheets, spreadsheetId, worksheet, messageCol, entry.index, 'Success')
      skipped++
      continue
    }

    let rowOutcome = 'Success'
    let rowFailed = false
    let journalFailure: unknown

    for (const step of pending) {
      try {
        await waitForNextRequest()
        await step.run()
        await journal.markDone(journalKey(spreadsheetId, worksheet, entry.violationId, step.step), step.hash)
      } catch (error) {
        rowFailed = true
        failed++
        if (isJournalStorageError(error)) journalFailure = error
        timedOut ||= isTimeoutError(error)
        rowOutcome = resolutionMessage(error)
        break
      }
    }

    if (!rowFailed) {
      appended++
    }

    await writeRowMessage(sheets, spreadsheetId, worksheet, messageCol, entry.index, rowOutcome)
    if (journalFailure) throw journalFailure

    processed++
    onProgress({
      percent: 50 + Math.floor((40 * processed) / Math.max(1, valid.length)),
      label: 'Executando',
      detail: `${processed} de ${valid.length} resoluções processadas.`,
    })
  }

  onProgress({ percent: 100, label: 'Concluído', detail: 'Resolução finalizada.' })
  return buildSummary({
    found: entriesForQueue(entries),
    valid: valid.length,
    invalid,
    blockedMessages: entries.filter((entry) => entry.kind === 'blocked').map((entry) => entry.message),
    skipped,
    appended,
    failed,
    timedOut,
  })
}

export async function executeSuspiciousResolution(
  spreadsheetId: string,
  _filters: SuspiciousResolutionFilters,
  deps: ResolutionDeps,
  onProgress: (progress: OperationProgress) => void,
): Promise<OperationSummary> {
  const { sheets, writes, journal } = deps
  const worksheet = suspiciousWorksheetConfig.name
  const messageCol = suspiciousWorksheetConfig.headers.indexOf('Message')

  onProgress({ percent: 10, label: 'Preparando', detail: 'Verificando a aba de resolução.' })
  await sheets.ensureWorksheet(spreadsheetId, suspiciousWorksheetConfig)

  onProgress({ percent: 30, label: 'Lendo fila', detail: 'Lendo os registros da fila de resolução.' })
  const rows = await sheets.readRows(spreadsheetId, worksheet)
  const entries = buildSuspectEntries(rows.slice(1))
  const valid = entries.filter((entry): entry is Extract<SuspectQueueEntry, { kind: 'valid' }> => entry.kind === 'valid')
  const invalid = entries.filter((entry) => entry.kind === 'invalid').length

  onProgress({ percent: 40, label: 'Validando', detail: `${valid.length} válidas, ${invalid} inválidas.` })

  let skipped = 0
  let appended = 0
  let failed = 0
  let timedOut = false
  let processed = 0
  const failedIds: string[] = []
  const waitForNextRequest = createRequestThrottle(deps.sleep)

  for (const entry of entries) {
    if (entry.kind === 'blocked') {
      skipped++
      continue
    }
    if (entry.kind === 'empty') {
      continue
    }
    if (entry.kind === 'invalid') {
      await writeRowMessage(sheets, spreadsheetId, worksheet, messageCol, entry.index, entry.reason)
      continue
    }

    const hash = `${entry.status}|${entry.description}`
    const key = journalKey(spreadsheetId, worksheet, entry.eventId, 'handle')
    if (await journal.isDone(key, hash)) {
      await writeRowMessage(sheets, spreadsheetId, worksheet, messageCol, entry.index, 'Success')
      skipped++
      continue
    }

    let rowOutcome = 'Success'
    let journalFailure: unknown
    try {
      await waitForNextRequest()
      await writes.handleSuspicious(entry.eventId, entry.status, entry.description)
      await journal.markDone(key, hash)
      appended++
    } catch (error) {
      failed++
      if (isJournalStorageError(error)) journalFailure = error
      timedOut ||= isTimeoutError(error)
      failedIds.push(entry.eventId)
      rowOutcome = resolutionMessage(error)
    }

    await writeRowMessage(sheets, spreadsheetId, worksheet, messageCol, entry.index, rowOutcome)
    if (journalFailure) throw journalFailure

    processed++
    onProgress({
      percent: 50 + Math.floor((40 * processed) / Math.max(1, valid.length)),
      label: 'Executando',
      detail: `${processed} de ${valid.length} resoluções processadas.`,
    })
  }

  onProgress({ percent: 100, label: 'Concluído', detail: 'Resolução finalizada.' })
  return buildSummary({
    found: entriesForQueue(entries),
    valid: valid.length,
    invalid,
    blockedMessages: entries.filter((entry) => entry.kind === 'blocked').map((entry) => entry.message),
    skipped,
    appended,
    failed,
    timedOut,
    failedIds,
  })
}

function buildViolationEntries(dataRows: string[][], filters: ViolationResolutionFilters): ViolationQueueEntry[] {
  const headers = violationsWorksheetConfig.headers
  const idCol = 0
  const offenderCol = headers.indexOf('OffenderId')
  const solucaoCol = headers.indexOf('Solução')
  const descricaoCol = headers.indexOf('Descrição')
  const initialCol = headers.indexOf('InitialDate')
  const endCol = headers.indexOf('EndDate')
  const messageCol = headers.indexOf('Message')

  return dataRows.map((row, index): ViolationQueueEntry => {
    const rawMessage = cellRaw(row, messageCol)
    if (rawMessage.trim() !== '') {
      return { kind: 'blocked', index, message: rawMessage }
    }

    const violationId = cell(row, idCol)
    const offenderId = cell(row, offenderCol)
    const solucao = cell(row, solucaoCol)
    const descricao = cell(row, descricaoCol)

    if (filters.action === 'notifyOnly') {
      if (!descricao) return { kind: 'empty', index }
    } else {
      if (!solucao && !descricao) return { kind: 'empty', index }
    }

    if (!violationId) return { kind: 'invalid', index, reason: 'ViolationId ausente' }
    if (filters.action !== 'notifyOnly') {
      if (!offenderId) return { kind: 'invalid', index, reason: 'OffenderId ausente' }
      if (!solucao || !validViolationSolutions.has(solucao)) {
        return { kind: 'invalid', index, reason: 'Solução ausente ou inválida' }
      }
    }
    if (!descricao) return { kind: 'invalid', index, reason: 'Descrição ausente' }

    return {
      kind: 'valid',
      index,
      violationId,
      offenderId,
      justification: solucao,
      description: descricao,
      dateInit: writeDate(cell(row, initialCol)),
      dateEnd: writeDate(cell(row, endCol)),
    }
  })
}

function buildSuspectEntries(dataRows: string[][]): SuspectQueueEntry[] {
  const headers = suspiciousWorksheetConfig.headers
  const idCol = 0
  const procedenciaCol = headers.indexOf('Procedência')
  const justificativaCol = headers.indexOf('Justificativa')
  const messageCol = headers.indexOf('Message')

  return dataRows.map((row, index): SuspectQueueEntry => {
    const rawMessage = cellRaw(row, messageCol)
    if (rawMessage.trim() !== '') {
      return { kind: 'blocked', index, message: rawMessage }
    }

    const eventId = cell(row, idCol)
    const procedencia = cell(row, procedenciaCol)
    const justificativa = cell(row, justificativaCol)

    if (!procedencia && !justificativa) return { kind: 'empty', index }

    if (!eventId) return { kind: 'invalid', index, reason: 'EventId ausente' }
    const status = suspiciousStatusByLabel.get(procedencia)
    if (!status) {
      return { kind: 'invalid', index, reason: 'Procedência ausente ou inválida' }
    }
    if (!justificativa) {
      return { kind: 'invalid', index, reason: 'Justificativa ausente' }
    }

    return { kind: 'valid', index, eventId, status, description: justificativa }
  })
}

interface ViolationStep {
  step: string
  hash: string
  run: () => Promise<void>
}

function buildViolationSteps(
  entry: Extract<ViolationQueueEntry, { kind: 'valid' }>,
  action: ViolationResolutionFilters['action'],
  writes: SacResolutionService,
): ViolationStep[] {
  const steps: ViolationStep[] = []

  if (action !== 'notifyOnly') {
    steps.push({
      step: 'justify',
      hash: `justify:${entry.justification}|${entry.description}|${entry.dateInit}|${entry.dateEnd}`,
      run: () =>
        writes.justifyViolations({
          violationIds: [entry.violationId],
          offenderIds: [entry.offenderId],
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

function entriesForQueue(entries: Array<{ kind: string }>): number {
  return entries.filter((entry) => entry.kind !== 'empty').length
}

export function journalKey(spreadsheetId: string, worksheet: string, recordId: string, step: string): string {
  return `${spreadsheetId}:${worksheet}:${recordId}:${step}`
}

function cell(row: string[], index: number): string {
  return index < row.length ? (row[index] ?? '').trim() : ''
}

function cellRaw(row: string[], index: number): string {
  return index < row.length ? (row[index] ?? '') : ''
}

function writeDate(value: string): string {
  const trimmed = value.trim()
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)) return trimmed
  return toSacTimestamp(new Date().toISOString().slice(0, 10), false)
}

function resolutionMessage(error: unknown): string {
  if (isTimeoutError(error)) return 'Checagem Manual'
  return error instanceof Error ? error.message : 'Falha ao executar a resolução.'
}

function isTimeoutError(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'kind' in error && error.kind === 'timeout')
}

function isJournalStorageError(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'kind' in error && error.kind === 'journal-storage')
}

function createRequestThrottle(sleep: ResolutionDeps['sleep']): () => Promise<void> {
  let requestStarted = false
  return async () => {
    if (requestStarted) await sleep(2000)
    requestStarted = true
  }
}

async function writeRowMessage(
  sheets: ResolutionDeps['sheets'],
  spreadsheetId: string,
  worksheet: string,
  messageCol: number,
  rowIndex: number,
  message: string,
): Promise<void> {
  const colLetter = columnLetter(messageCol)
  const rowNumber = rowIndex + 2
  const range = a1Range(worksheet, `${colLetter}${rowNumber}:${colLetter}${rowNumber}`)
  await sheets.updateValues(spreadsheetId, range, [[message]])
}

function buildSummary(input: {
  found: number
  valid: number
  invalid: number
  blockedMessages: string[]
  skipped: number
  appended: number
  failed: number
  timedOut: boolean
  failedIds?: string[]
}): OperationSummary {
  const { found, valid, invalid, blockedMessages, skipped, appended, failed, timedOut, failedIds = [] } = input
  let error: string | undefined
  if (failed > 0) {
    const ids = failedIds.slice(0, 3).join(', ')
    const idSuffix = ids ? ` (${ids}${failedIds.length > 3 ? '...' : ''})` : ''
    error = timedOut
      ? `${failed} resolução(ões) falhou(ram)${idSuffix}. Verifique a coluna Message: confira no SAC24 linhas com "Checagem Manual" antes de limpar a mensagem e tentar novamente.`
      : `${failed} resolução(ões) falhou(ram)${idSuffix}. Verifique a coluna Message e limpe a mensagem antes de tentar novamente.`
  } else if (blockedMessages.length > 0) {
    const manualCheck = blockedMessages.some((message) => message.trim() === 'Checagem Manual')
    const blockedMessage = manualCheck
      ? 'As linhas da fila já possuem Message. Confira no SAC24 as linhas com "Checagem Manual" e limpe a mensagem somente após verificar o resultado.'
      : 'As linhas da fila já possuem Message. Inspecione o resultado e limpe a mensagem antes de tentar novamente.'
    error = valid === 0 && invalid > 0
      ? `Nenhuma linha da fila contém instruções válidas de resolução. ${blockedMessage}`
      : blockedMessage
  } else if (valid === 0 && invalid > 0) {
    error = 'Nenhuma linha da fila contém instruções válidas de resolução.'
  }
  return { found, valid, skipped, appended, failed, error }
}
