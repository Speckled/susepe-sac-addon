export const UI_STORAGE_KEY = 'sac-addon-ui-state-v1'

export interface PersistedShellUiState {
  version: 1
  filters: Partial<Record<string, unknown>>
  accordionOpen: Partial<Record<string, boolean>>
}

export interface UiStorage {
  load(): Promise<PersistedShellUiState | null>
  save(state: PersistedShellUiState): Promise<void>
}

export function createMemoryUiStorage(): UiStorage {
  let data: PersistedShellUiState | null = null
  return {
    async load() {
      return data
    },
    async save(state) {
      data = JSON.parse(JSON.stringify(state)) as PersistedShellUiState
    },
  }
}

export function createUiStorage(): UiStorage {
  if (typeof chrome !== 'undefined' && chrome.runtime?.id && chrome.storage?.local) {
    return {
      async load() {
        const result = await chrome.storage.local.get(UI_STORAGE_KEY)
        return (result[UI_STORAGE_KEY] as PersistedShellUiState | undefined) ?? null
      },
      async save(state) {
        await chrome.storage.local.set({ [UI_STORAGE_KEY]: state })
      },
    }
  }

  return {
    async load() {
      try {
        const raw = window.localStorage.getItem(UI_STORAGE_KEY)
        return raw ? (JSON.parse(raw) as PersistedShellUiState) : null
      } catch {
        return null
      }
    },
    async save(state) {
      try {
        window.localStorage.setItem(UI_STORAGE_KEY, JSON.stringify(state))
      } catch {
        // armazenamento indisponível: persistência é opcional
      }
    },
  }
}
