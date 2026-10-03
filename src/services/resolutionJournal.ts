export interface ResolutionJournal {
  isDone(key: string, hash: string): Promise<boolean>
  markDone(key: string, hash: string): Promise<void>
}

const STORAGE_KEY = 'sacAddonResolutionJournal'

type JournalStore = Record<string, string>

export function createChromeResolutionJournal(): ResolutionJournal {
  async function readStore(): Promise<JournalStore> {
    try {
      const result = await chrome.storage.local.get(STORAGE_KEY)
      const value = result[STORAGE_KEY]
      return value && typeof value === 'object' ? (value as JournalStore) : {}
    } catch {
      return {}
    }
  }

  async function writeStore(store: JournalStore): Promise<void> {
    try {
      await chrome.storage.local.set({ [STORAGE_KEY]: store })
    } catch {
      // Storage failure must not block the resolution pipeline.
    }
  }

  return {
    async isDone(key, hash) {
      return (await readStore())[key] === hash
    },
    async markDone(key, hash) {
      const store = await readStore()
      store[key] = hash
      await writeStore(store)
    },
  }
}

export function createMemoryResolutionJournal(initial: JournalStore = {}): ResolutionJournal {
  const store: JournalStore = { ...initial }
  return {
    async isDone(key, hash) {
      return store[key] === hash
    },
    async markDone(key, hash) {
      store[key] = hash
    },
  }
}