import type { GoogleApiClient, GoogleApiRequestError } from './googleApi'

const DRIVE_FILES_URL = 'https://www.googleapis.com/drive/v3/files'

export interface DriveSearchOptions {
  name: string
  mimeType?: string
}

export interface DriveFile {
  id: string
  name: string
  modifiedTime: string
  mimeType: string
}

export function createGoogleDriveService(client: GoogleApiClient) {
  async function searchFiles(options: DriveSearchOptions): Promise<DriveFile[]> {
    const escapedName = options.name.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
    const mimeClause = options.mimeType ? ` and mimeType='${options.mimeType}'` : " and mimeType='application/vnd.google-apps.spreadsheet'"
    const query = `name='${escapedName}' and trashed=false${mimeClause}`
    const url = `${DRIVE_FILES_URL}?q=${encodeURIComponent(query)}&orderBy=modifiedTime desc&pageSize=10&fields=${encodeURIComponent('files(id,name,modifiedTime,mimeType)')}`

    const result = await client.request<{ files: DriveFile[] }>(url)
    return result.files ?? []
  }

  async function createSpreadsheet(name: string): Promise<{ id: string; name: string }> {
    const result = await client.request<{ id: string; name: string }>(DRIVE_FILES_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        mimeType: 'application/vnd.google-apps.spreadsheet',
      }),
    })

    return { id: result.id, name: result.name }
  }

  return { searchFiles, createSpreadsheet }
}

export type GoogleDriveService = ReturnType<typeof createGoogleDriveService>
