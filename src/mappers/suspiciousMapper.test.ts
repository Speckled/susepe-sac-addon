import { describe, expect, it } from 'vitest'
import { mapSuspiciousEvents } from './suspiciousMapper'
import type { SacOffenderDto, SacLocationDto } from '../types/sac'

describe('suspiciousMapper', () => {
  it('mapeia eventos suspeitos para o contrato da planilha', () => {
    const offenders: Record<string, SacOffenderDto> = {
      '1361591': { offender_id: '1361591', name: 'Maria Souza', offender_prontuary: '67890' },
    }
    const locations: Record<string, SacLocationDto> = {
      '6': { location_id: 6, location_name: '10ª Região - IPME 10', region: '10ª Região' },
    }
    const users: Record<string, { name?: string }> = {
      '42': { name: 'Operador Teste' },
    }

    const rows = mapSuspiciousEvents(
      [
        {
          eventId: '68920',
          offenderId: 1361591,
          category: 'jamming',
          score: '',
          details: '{"key":"value"}',
          initDate: '2026-09-25 22:02:54',
          endDate: '2026-09-25 23:48:54',
          locationId: 6,
          handleDate: null,
          handleDescription: '',
          handleStatus: '',
          userHandlerId: 42,
        },
      ],
      offenders,
      locations,
      users,
    )

    expect(rows).toHaveLength(1)
    expect(rows[0].EventId).toBe('68920')
    expect(rows[0].OffenderName).toBe('Maria Souza')
    expect(rows[0].EstablishmentName).toBe('10ª Região - IPME 10')
    expect(rows[0].UserHandlerName).toBe('Operador Teste')
    expect(rows[0].Details).toBe('{"key":"value"}')
    expect(rows[0].Procedência).toBe('')
    expect(rows[0].Justificativa).toBe('')
    expect(rows[0].Message).toBe('')
  })
})
