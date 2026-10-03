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
      if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
      return Object.fromEntries(
        Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
      )
    } catch (error) {
      throw journalStorageError('Não foi possível ler o journal de resolução.', error)
    }
  }

  async function writeStore(store: JournalStore): Promise<void> {
    try {
      await chrome.storage.local.set({ [STORAGE_KEY]: store })
    } catch (error) {
      throw journalStorageError('Não foi possível gravar o journal de resolução.', error)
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

function journalStorageError(message: string, cause: unknown): Error {
  return Object.assign(new Error(message, { cause }), { kind: 'journal-storage' as const })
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
