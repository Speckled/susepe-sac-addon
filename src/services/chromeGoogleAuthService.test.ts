import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChromeGoogleAuthService } from './chromeGoogleAuthService'

const getAuthToken = vi.fn()
const removeCachedAuthToken = vi.fn()
const clearAllCachedAuthTokens = vi.fn()

describe('ChromeGoogleAuthService', () => {
  beforeEach(() => {
    vi.stubGlobal('chrome', {
      runtime: { id: 'igiaibiafbkhjaigcojldfcngkpnkbpd' },
      identity: {
        getAuthToken,
        removeCachedAuthToken,
        clearAllCachedAuthTokens,
      },
    })
    getAuthToken.mockReset()
    removeCachedAuthToken.mockReset().mockResolvedValue(undefined)
    clearAllCachedAuthTokens.mockReset().mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('autentica interativamente e carrega o perfil Google', async () => {
    getAuthToken.mockResolvedValue({ token: 'access-token' })
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ name: 'Usuário Real', email: 'real@example.com' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const service = new ChromeGoogleAuthService()
    await expect(service.signIn()).resolves.toEqual({
      name: 'Usuário Real',
      email: 'real@example.com',
    })

    expect(getAuthToken).toHaveBeenCalledWith({
      interactive: true,
      enableGranularPermissions: true,
    })
    expect(fetchMock).toHaveBeenCalledWith(
      'https://www.googleapis.com/oauth2/v3/userinfo',
      { headers: { Authorization: 'Bearer access-token' } },
    )
  })

  it('não abre uma janela ao restaurar uma sessão inexistente', async () => {
    getAuthToken.mockRejectedValue(new Error('The user is not signed in.'))
    const service = new ChromeGoogleAuthService()

    await expect(service.restoreSession()).resolves.toBeNull()
    expect(getAuthToken).toHaveBeenCalledWith({
      interactive: false,
      enableGranularPermissions: true,
    })
  })

  it('revoga o token e limpa o cache ao sair', async () => {
    getAuthToken.mockResolvedValue({ token: 'access-token' })
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ email: 'real@example.com' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    const service = new ChromeGoogleAuthService()
    await service.signIn()
    await service.signOut()

    expect(fetchMock).toHaveBeenLastCalledWith(
      'https://oauth2.googleapis.com/revoke?token=access-token',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      },
    )
    expect(clearAllCachedAuthTokens).toHaveBeenCalledOnce()
  })
})
