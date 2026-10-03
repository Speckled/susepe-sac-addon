import { afterEach, describe, expect, it, vi } from 'vitest'
import { createChromeResolutionJournal } from './resolutionJournal'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('createChromeResolutionJournal', () => {
  it('propaga falhas de leitura para impedir execução sem o journal', async () => {
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn().mockRejectedValue(new Error('Storage unavailable')),
          set: vi.fn(),
        },
      },
    })

    await expect(createChromeResolutionJournal().isDone('key', 'hash')).rejects.toMatchObject({
      kind: 'journal-storage',
      message: 'Não foi possível ler o journal de resolução.',
    })
  })

  it('propaga falhas de escrita depois de ler o estado existente', async () => {
    const set = vi.fn().mockRejectedValue(new Error('Quota exceeded'))
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn().mockResolvedValue({ sacAddonResolutionJournal: { existing: 'hash-1' } }),
          set,
        },
      },
    })

    await expect(createChromeResolutionJournal().markDone('new', 'hash-2')).rejects.toMatchObject({
      kind: 'journal-storage',
      message: 'Não foi possível gravar o journal de resolução.',
    })
    expect(set).toHaveBeenCalledWith({
      sacAddonResolutionJournal: { existing: 'hash-1', new: 'hash-2' },
    })
  })

  it('ignora entradas persistidas que não sejam hashes string', async () => {
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn().mockResolvedValue({
            sacAddonResolutionJournal: { valid: 'hash', invalid: 123 },
          }),
          set: vi.fn(),
        },
      },
    })

    const journal = createChromeResolutionJournal()
    await expect(journal.isDone('valid', 'hash')).resolves.toBe(true)
    await expect(journal.isDone('invalid', '123')).resolves.toBe(false)
  })
})
