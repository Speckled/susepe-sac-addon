import { computed, reactive, readonly, shallowRef } from 'vue'
import type { AddonServices, OperationContext } from '../services/contracts'
import { MockOperationError } from '../services/mockServices'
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

export function useAddonShell(services: AddonServices) {
  const account = reactive<AccountState>({ status: 'idle', profile: null, error: null })
  const sacSession = reactive<SacSessionState>({ status: 'idle', tabTitle: null, checkedAt: null })
  const spreadsheet = reactive<SpreadsheetState>({
    status: 'idle',
    id: null,
    name: 'sac-addon-sheet',
    error: null,
  })
  const dateRange = getLastSevenDayRange()
  const operations = reactive<OperationsState>({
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
  })
  const authShouldFail = shallowRef(false)
  const activeOperation = shallowRef<OperationId | null>(null)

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

  async function signIn() {
    account.status = 'loading'
    account.error = null
    try {
      account.profile = await services.auth.signIn({ fail: authShouldFail.value })
      account.status = 'ready'
    } catch (error) {
      account.status = 'error'
      account.error = error instanceof Error ? error.message : 'Falha inesperada na autenticação.'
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
    }
  }

  async function signOut() {
    await services.auth.signOut()
    Object.assign(account, { status: 'idle', profile: null, error: null })
    Object.assign(spreadsheet, { status: 'idle', id: null, error: null })
    sacSession.status = 'idle'
  }

  async function checkSacSession() {
    sacSession.status = 'checking'
    try {
      Object.assign(sacSession, await services.session.check())
    } catch (error) {
      sacSession.status = 'unauthenticated'
      sacSession.tabTitle = null
      sacSession.checkedAt = new Intl.DateTimeFormat('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date())
    }
  }

  async function connectSpreadsheet() {
    spreadsheet.status = 'loading'
    spreadsheet.error = null
    try {
      Object.assign(spreadsheet, await services.spreadsheet.connect(readonly(account)))
    } catch (error) {
      spreadsheet.status = 'error'
      spreadsheet.error = error instanceof Error ? error.message : 'Não foi possível conectar a planilha.'
    }
  }

  function updateFilters<T extends OperationId>(id: T, filters: OperationFiltersById[T]) {
    operations[id].filters = filters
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
        operation.error = summary.error ?? `${summary.failed} registros não foram gravados. Execute novamente para retomar a sincronização.`
        operation.progress = null
        return
      }
      operation.progress = { percent: 100, label: 'Concluído', detail: 'A operação foi finalizada.' }
      operation.status = summary.found === 0 ? 'empty' : 'success'
    } catch (error) {
      operation.status = 'error'
      operation.progress = null
      operation.error = error instanceof Error ? error.message : 'A operação não pôde ser concluída.'
      if ((error instanceof MockOperationError && error.code === 'session-expired') || isSessionExpiredError(error)) {
        sacSession.status = 'expired'
      }
    } finally {
      activeOperation.value = null
    }
  }

  return {
    account: readonly(account),
    sacSession: readonly(sacSession),
    spreadsheet: readonly(spreadsheet),
    operations: readonly(operations),
    authShouldFail,
    activeOperation: readonly(activeOperation),
    prerequisitesReady,
    executionHint,
    signIn,
    restoreAccount,
    signOut,
    checkSacSession,
    connectSpreadsheet,
    updateFilters,
    updateScenario,
    execute,
  }
}

function isSessionExpiredError(error: unknown): boolean {
  return error instanceof Error && 'kind' in error && error.kind === 'session-expired'
}

function buildRequest(id: OperationId, operations: OperationsState): OperationRequest {
  switch (id) {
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
