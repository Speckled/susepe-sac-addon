export interface GoogleApiError {
  error?: {
    code: number
    message: string
    status: string
    errors?: Array<{ domain: string; reason: string; message: string }>
  }
}
