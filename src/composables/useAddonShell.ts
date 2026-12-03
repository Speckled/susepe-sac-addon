import { computed, reactive, readonly, shallowRef } from 'vue'
import type { AddonServices, OperationContext } from '../services/contracts'
import { MockOperationError } from '../services/mockServices'
import { createUiStorage, type PersistedShellUiState, type UiStorage } from '../services/uiStorage'
import type {
  AccountState,
  MockScenario,
  OperationFiltersById,
  OperationId,
  OperationRequest,
  OperationState,
  OperationsState,
  SacSessionState,
  SpreadsheetState,
} from '../types/addon'
import { getLastSevenDayRange } from '../utils/dateRange'
import { useToasts } from './useToasts'

const OPERATION_IDS = ['violations', 'suspicious', 'violationsResolution', 'suspiciousResolution', 'monitored'] as const satisfies readonly OperationId[]

const createOperation = <T extends OperationId>(
  id: T,
  filters: OperationFiltersById[T],
): OperationState<T> => ({
  id,
  status: 'idle',
  scenario: 'success',
  filters,
  progress: null,
  summary: null,
  error: null,
})

function createDefaultOperations(): OperationsState {
  const dateRange = getLastSevenDayRange()
  return {
    violations: createOperation('violations', {
      ...dateRange,
      regions: [],
      locationIds: [],
      violationTypes: [],
      historyType: 'allViolations',
      minDurationSeconds: null,
      maxDurationSeconds: null,
    }),
    suspicious: createOperation('suspicious', {
      ...dateRange,
      regions: [],
      locationIds: [],
      categories: [],
      handledStatus: null,
    }),
    violationsResolution: createOperation('violationsResolution', { action: 'justifyAndNotify' }),
    suspiciousResolution: createOperation('suspiciousResolution', {}),
    monitored: createOperation('monitored', {}),
  }
}

export function useAddonShell(services: AddonServices, uiStorage: UiStorage = createUiStorage()) {
  const account = reactive<AccountState>({ status: 'idle', profile: null, error: null })
  const sacSession = reactive<SacSessionState>({ status: 'idle', tabTitle: null, checkedAt: null })
  const spreadsheet = reactive<SpreadsheetState>({
    status: 'idle',
    id: null,
    name: 'sac-addon-sheet',
    error: null,
  })
  const operations = reactive<OperationsState>(createDefaultOperations())
  const accordionOpen = reactive<Record<OperationId, boolean>>({
    violations: true,
    suspicious: false,
    violationsResolution: false,
    suspiciousResolution: false,
    monitored: false,
  })
  const authShouldFail = shallowRef(false)
  const activeOperation = shallowRef<OperationId | null>(null)
  const { toasts, pushToast, dismissToast } = useToasts()

  let persistTimer: ReturnType<typeof setTimeout> | null = null

  const prerequisitesReady = computed(
    () =>
      account.status === 'ready' &&
      sacSession.status === 'authenticated' &&
      spreadsheet.status === 'ready',
  )

  const executionHint = computed(() => {
    if (account.status !== 'ready') return 'Entre com o Google para liberar as operações.'
    if (sacSession.status !== 'authenticated') return 'Confirme uma sessão válida do SAC24.'
    if (spreadsheet.status !== 'ready') return 'Conecte a planilha de destino.'
    return null
  })

  function schedulePersist() {
    if (persistTimer) clearTimeout(persistTimer)
    persistTimer = setTimeout(() => {
      void persistNow()
    }, 250)
  }

  async function persistNow() {
    const state: PersistedShellUiState = {
      version: 1,
      filters: JSON.parse(
        JSON.stringify(Object.fromEntries(OPERATION_IDS.map((id) => [id, operations[id].filters]))),
      ),
      accordionOpen: JSON.parse(JSON.stringify({ ...accordionOpen })),
    }
    await uiStorage.save(state)
  }

  async function hydrate() {
    const saved = await uiStorage.load()
    if (!saved || saved.version !== 1) return

    for (const id of OPERATION_IDS) {
      const open = saved.accordionOpen?.[id]
      if (typeof open === 'boolean') accordionOpen[id] = open

      const filters = saved.filters?.[id]
      if (filters && typeof filters === 'object') {
        operations[id].filters = { ...operations[id].filters, ...filters } as OperationFiltersById[typeof id]
      }
    }
  }

  void hydrate()

  function setAccordionOpen(id: OperationId, open: boolean) {
    accordionOpen[id] = open
    schedulePersist()
  }

  async function signIn() {
    account.status = 'loading'
    account.error = null
    try {
      account.profile = await services.auth.signIn({ fail: authShouldFail.value })
      account.status = 'ready'
      pushToast('success', 'Conta Google conectada.')
    } catch (error) {
      account.status = 'error'
      account.error = error instanceof Error ? error.message : 'Falha inesperada na autenticação.'
      pushToast('error', account.error)
    }
  }

  async function restoreAccount() {
    account.status = 'loading'
    try {
      const profile = await services.auth.restoreSession()
      if (profile) {
        account.profile = profile
        account.status = 'ready'
        return
      }
      account.status = 'idle'
    } catch (error) {
      account.status = 'error'
      account.error = error instanceof Error ? error.message : 'Falha ao restaurar a sessão.'
      pushToast('error', account.error)
    }
  }

  async function signOut() {
    await services.auth.signOut()
    Object.assign(account, { status: 'idle', profile: null, error: null })
    Object.assign(spreadsheet, { status: 'idle', id: null, error: null })
    sacSession.status = 'idle'
    pushToast('info', 'Sessão encerrada.')
  }

  async function checkSacSession() {
    sacSession.status = 'checking'
    try {
      const result = await services.session.check()
      Object.assign(sacSession, result)
      if (result.status === 'authenticated') {
        pushToast('success', 'Sessão SAC24 confirmada.')
      } else {
        pushToast('error', 'Sessão do SAC24 não encontrada. Abra o SAC24 e faça login.')
      }
    } catch (error) {
      sacSession.status = 'unauthenticated'
      sacSession.tabTitle = null
      sacSession.checkedAt = new Intl.DateTimeFormat('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date())
      pushToast('error', 'Sessão do SAC24 não encontrada. Abra o SAC24 e faça login.')
    }
  }

  async function connectSpreadsheet() {
    spreadsheet.status = 'loading'
    spreadsheet.error = null
    try {
      const result = await services.spreadsheet.connect(readonly(account))
      Object.assign(spreadsheet, result)
      if (result.status === 'ready') {
        pushToast('success', `Planilha ${result.name ?? spreadsheet.name} conectada.`)
      } else {
        pushToast('error', result.error ?? 'Não foi possível conectar a planilha.')
      }
    } catch (error) {
      spreadsheet.status = 'error'
      spreadsheet.error = error instanceof Error ? error.message : 'Não foi possível conectar a planilha.'
      pushToast('error', spreadsheet.error)
    }
  }

  function updateFilters<T extends OperationId>(id: T, filters: OperationFiltersById[T]) {
    operations[id].filters = filters
    schedulePersist()
  }

  function updateScenario(id: OperationId, scenario: MockScenario) {
    operations[id].scenario = scenario
  }

  async function execute(id: OperationId) {
    if (!prerequisitesReady.value || activeOperation.value) return

    const operation = operations[id]
    activeOperation.value = id
    Object.assign(operation, {
      status: 'running',
      progress: { percent: 5, label: 'Iniciando', detail: 'Preparando a extração.' },
      summary: null,
      error: null,
    })

    try {
      const request: OperationRequest = buildRequest(id, operations)

      const context: OperationContext = {
        account: readonly(account),
        spreadsheet: readonly(spreadsheet),
      }

      const summary = await services.operation.execute(context, request, operation.scenario, (progress) => {
        operation.progress = progress
      })

      operation.summary = summary
      if (summary.failed > 0 || summary.error) {
        operation.status = 'error'
        operation.error =
          summary.error ?? `${summary.failed} registros não foram gravados. Execute novamente para retomar a sincronização.`
        operation.progress = null
        pushToast('error', operation.error)
        return
      }
      operation.progress = { percent: 100, label: 'Concluído', detail: 'A operação foi finalizada.' }
      operation.status = summary.found === 0 ? 'empty' : 'success'
      if (operation.status === 'empty') {
        pushToast('info', 'Nenhum registro encontrado para os filtros informados.')
      } else {
        pushToast('success', `Sincronização concluída: ${summary.appended} registros gravados.`)
      }
    } catch (error) {
      operation.status = 'error'
      operation.progress = null
      operation.error = error instanceof Error ? error.message : 'A operação não pôde ser concluída.'
      if ((error instanceof MockOperationError && error.code === 'session-expired') || isSessionExpiredError(error)) {
        sacSession.status = 'expired'
      }
      pushToast('error', operation.error)
    } finally {
      activeOperation.value = null
    }
  }

  return {
    account: readonly(account),
    sacSession: readonly(sacSession),
    spreadsheet: readonly(spreadsheet),
    operations: readonly(operations),
    accordionOpen: readonly(accordionOpen),
    authShouldFail,
    activeOperation: readonly(activeOperation),
    prerequisitesReady,
    executionHint,
    toasts,
    dismissToast,
    signIn,
    restoreAccount,
    signOut,
    checkSacSession,
    connectSpreadsheet,
    updateFilters,
    updateScenario,
    setAccordionOpen,
    execute,
  }
}

function isSessionExpiredError(error: unknown): boolean {
  return error instanceof Error && 'kind' in error && error.kind === 'session-expired'
}

function buildRequest(id: OperationId, operations: OperationsState): OperationRequest {
  switch (id) {
    case 'monitored':
      return { operation: 'monitored', filters: operations.monitored.filters }
    case 'violations':
      return { operation: 'violations', filters: operations.violations.filters }
    case 'suspicious':
      return { operation: 'suspicious', filters: operations.suspicious.filters }
    case 'violationsResolution':
      return { operation: 'violationsResolution', filters: operations.violationsResolution.filters }
    case 'suspiciousResolution':
      return { operation: 'suspiciousResolution', filters: operations.suspiciousResolution.filters }
  }
}
