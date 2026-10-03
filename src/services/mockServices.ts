import type { AddonServices, OperationContext } from './contracts'
import type { AccountState, MockScenario, OperationProgress, OperationSummary, SpreadsheetState } from '../types/addon'

const pause = (milliseconds: number) => new Promise((resolve) => window.setTimeout(resolve, milliseconds))

const progressSteps: OperationProgress[] = [
  { percent: 18, label: 'Preparando', detail: 'Validando acesso e parâmetros da operação.' },
  { percent: 42, label: 'Extraindo', detail: 'Lendo os registros da sessão SAC24.' },
  { percent: 68, label: 'Normalizando', detail: 'Validando e organizando os dados encontrados.' },
  { percent: 88, label: 'Sincronizando', detail: 'Substituindo o conteúdo da aba.' },
]

const scenarioResults: Record<Exclude<MockScenario, 'session-expired'>, OperationSummary> = {
  success: { found: 48, valid: 46, skipped: 7, appended: 39, failed: 2 },
  empty: { found: 0, valid: 0, skipped: 0, appended: 0, failed: 0 },
  'partial-failure': { found: 48, valid: 44, skipped: 6, appended: 31, failed: 7 },
}

export class MockOperationError extends Error {
  constructor(
    message: string,
    readonly code: 'session-expired',
  ) {
    super(message)
  }
}

export function createMockServices(stepDelay = 260): AddonServices {
  return {
    auth: {
      async signIn(options) {
        await pause(stepDelay)
        if (options?.fail) {
          throw new Error('Não foi possível concluir a autenticação de teste.')
        }
        return { name: 'Usuário de teste', email: 'teste@example.com' }
      },
      async restoreSession() {
        return null
      },
      async getAccessToken() {
        return 'mock-google-access-token'
      },
      async signOut() {
        await pause(stepDelay / 2)
      },
    },
    session: {
      async check() {
        await pause(stepDelay)
        return {
          status: 'authenticated',
          tabTitle: 'SAC24 - Painel principal',
          checkedAt: new Intl.DateTimeFormat('pt-BR', {
            hour: '2-digit',
            minute: '2-digit',
          }).format(new Date()),
        }
      },
    },
    spreadsheet: {
      async connect(_account: Readonly<AccountState>): Promise<SpreadsheetState> {
        await pause(stepDelay)
        return {
          status: 'ready',
          id: 'mock-sac-addon-sheet',
          name: 'sac-addon-sheet',
          error: null,
        }
      },
      async clear(_spreadsheetId: string): Promise<void> {
        await pause(stepDelay)
      },
    },
    operation: {
      async execute(
        _context: OperationContext,
        _request,
        scenario,
        onProgress,
      ) {
        for (const step of progressSteps) {
          await pause(stepDelay)
          onProgress(step)
          if (scenario === 'session-expired' && step.percent >= 42) {
            throw new MockOperationError('A sessão do SAC24 expirou durante a extração.', 'session-expired')
          }
        }

        if (scenario === 'session-expired') {
          throw new MockOperationError('A sessão do SAC24 expirou durante a extração.', 'session-expired')
        }

        await pause(stepDelay)
        return scenarioResults[scenario]
      },
    },
  }
}
