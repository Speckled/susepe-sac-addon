import type {
  AccountState,
  GoogleProfile,
  MockScenario,
  OperationProgress,
  OperationRequest,
  OperationSummary,
  SacSessionState,
  SpreadsheetState,
} from '../types/addon'

export interface GoogleAuthService {
  signIn(options?: { fail?: boolean }): Promise<GoogleProfile>
  restoreSession(): Promise<GoogleProfile | null>
  getAccessToken(options?: { interactive?: boolean; forceRefresh?: boolean }): Promise<string>
  signOut(): Promise<void>
}

export interface SacSessionService {
  check(): Promise<SacSessionState>
}

export interface SpreadsheetService {
  connect(account: Readonly<AccountState>): Promise<SpreadsheetState>
  clear(spreadsheetId: string): Promise<void>
}

export interface OperationContext {
  account: Readonly<AccountState>
  spreadsheet: Readonly<SpreadsheetState>
}

export interface OperationService {
  execute(
    context: OperationContext,
    request: OperationRequest,
    scenario: MockScenario,
    onProgress: (progress: OperationProgress) => void,
  ): Promise<OperationSummary>
}

export interface AddonServices {
  auth: GoogleAuthService
  session: SacSessionService
  spreadsheet: SpreadsheetService
  operation: OperationService
}
