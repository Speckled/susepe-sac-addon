import type { GoogleProfile } from '../types/addon'
import type { GoogleAuthService } from './contracts'

const USER_INFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo'
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke'

interface GoogleUserInfo {
  email?: unknown
  name?: unknown
}

export class ChromeGoogleAuthService implements GoogleAuthService {
  private accessToken: string | null = null

  async signIn(_options?: { fail?: boolean }): Promise<GoogleProfile> {
    const token = await this.getAccessToken({ interactive: true })
    return this.fetchProfileWithTokenRefresh(token, true)
  }

  async restoreSession(): Promise<GoogleProfile | null> {
    try {
      const token = await this.getAccessToken({ interactive: false })
      return await this.fetchProfileWithTokenRefresh(token, false)
    } catch {
      return null
    }
  }

  async getAccessToken(options: { interactive?: boolean; forceRefresh?: boolean } = {}): Promise<string> {
    try {
      if (options.forceRefresh && this.accessToken) {
        await chrome.identity.removeCachedAuthToken({ token: this.accessToken })
        this.accessToken = null
      }

      const result = await chrome.identity.getAuthToken({
        interactive: options.interactive ?? false,
        enableGranularPermissions: true,
      })

      if (!result.token) {
        throw new Error('O Google não retornou um token de acesso.')
      }

      this.accessToken = result.token
      return result.token
    } catch (error) {
      throw new Error(this.authErrorMessage(error))
    }
  }

  async signOut(): Promise<void> {
    let token = this.accessToken

    if (!token) {
      try {
        token = await this.getAccessToken({ interactive: false })
      } catch {
        token = null
      }
    }

    if (token) {
      try {
        await fetch(`${REVOKE_URL}?token=${encodeURIComponent(token)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        })
      } catch {
        // Local sign-out must still complete if Google is temporarily unavailable.
      }
    }

    await chrome.identity.clearAllCachedAuthTokens()
    this.accessToken = null
  }

  private async fetchProfileWithTokenRefresh(token: string, interactive: boolean): Promise<GoogleProfile> {
    let response = await this.fetchProfile(token)

    if (response.status === 401) {
      await chrome.identity.removeCachedAuthToken({ token })
      this.accessToken = null
      const refreshedToken = await this.getAccessToken({ interactive, forceRefresh: true })
      response = await this.fetchProfile(refreshedToken)
    }

    if (!response.ok) {
      throw new Error('Não foi possível consultar o perfil da conta Google.')
    }

    const userInfo = (await response.json()) as GoogleUserInfo
    if (typeof userInfo.email !== 'string' || !userInfo.email) {
      throw new Error('A conta Google não forneceu um endereço de e-mail.')
    }

    const name =
      typeof userInfo.name === 'string' && userInfo.name.trim()
        ? userInfo.name.trim()
        : userInfo.email.split('@')[0]

    return { name, email: userInfo.email }
  }

  private fetchProfile(token: string) {
    return fetch(USER_INFO_URL, {
      headers: { Authorization: `Bearer ${token}` },
    })
  }

  private authErrorMessage(error: unknown) {
    const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase()

    if (message.includes('bad client id') || message.includes('invalid_client')) {
      return 'O cliente OAuth não corresponde a esta extensão.'
    }
    if (message.includes('not signed in') || message.includes('user is not signed')) {
      return 'Entre em uma conta Google no Chrome e tente novamente.'
    }
    if (message.includes('denied') || message.includes('cancel') || message.includes('approve')) {
      return 'A autorização do Google foi cancelada ou recusada.'
    }

    return 'Não foi possível autenticar com o Google.'
  }
}
