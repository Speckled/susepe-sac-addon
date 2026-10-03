import { describe, expect, it } from 'vitest'
import manifest from '../../public/manifest.json'
import { suspiciousHeaders, violationHeaders } from './addon'

const FIXED_EXTENSION_ID = 'igiaibiafbkhjaigcojldfcngkpnkbpd'

async function deriveExtensionId(publicKey: string) {
  const bytes = Uint8Array.from(atob(publicKey), (character) => character.charCodeAt(0))
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))

  return [...digest.slice(0, 16)]
    .flatMap((byte) => [byte >> 4, byte & 15])
    .map((nibble) => String.fromCharCode('a'.charCodeAt(0) + nibble))
    .join('')
}

describe('identidade da extensão', () => {
  it('mantém o ID configurado no cliente OAuth do GCP', async () => {
    expect(await deriveExtensionId(manifest.key)).toBe(FIXED_EXTENSION_ID)
  })
})

describe('contrato da planilha de violações', () => {
  it('mantém os cabeçalhos na ordem lida pelo protótipo', () => {
    expect(violationHeaders).toEqual([
      'ViolationId',
      'OffenderId',
      'OffenderName',
      'InfopenCode',
      'EstablishmentId',
      'EstablishmentName',
      'InitialDate',
      'EndDate',
      'Duration',
      'Status',
      'DeviceStatus',
      'ViolationTypeId',
      'ViolationType',
      'Solução',
      'Descrição',
      'Message',
    ])
  })
})

describe('contrato da planilha de jammers', () => {
  it('mantém os cabeçalhos incluindo Procedência, Justificativa e Message', () => {
    expect(suspiciousHeaders).toEqual([
      'EventId',
      'OffenderId',
      'OffenderName',
      'InfopenCode',
      'EstablishmentId',
      'EstablishmentName',
      'Region',
      'Category',
      'Score',
      'Details',
      'InitialDate',
      'EndDate',
      'Duration',
      'HandleDate',
      'HandleStatus',
      'HandleDescription',
      'UserHandlerId',
      'UserHandlerName',
      'Procedência',
      'Justificativa',
      'Message',
    ])
  })
})
