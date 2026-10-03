import { describe, expect, it } from 'vitest'
import { mapViolations } from './violationMapper'
import type { SacExtractResult } from '../types/sac'

describe('violationMapper', () => {
  it('mapeia linhas posicionais para o contrato da planilha', () => {
    const result: SacExtractResult = {
      schema: ['id_violacao', 'id_monitorado', 'location_id', 'violation_pos_type_id', 'date_init_violation', 'date_violation_end', 'justifications_status', 'device_status'],
      dictionaries: {
        locations: {
          '6': { location_id: 6, location_name: '10ª Região - IPME 10', region: '10ª Região' },
        },
        offenders: {
          '2845402': { offender_id: '2845402', name: 'João da Silva', offender_prontuary: '12345' },
        },
        violationTypes: {
          '401': { violation_type_id: 401, violation_type_full_name: 'Área de inclusão' },
        },
      },
      rows: [['878554580', '2845402', '6', '401', '2026-09-25 10:00:00', '2026-09-25 11:30:00', 'Em análise', 'Ativo']],
    }

    const rows = mapViolations(result)

    expect(rows).toHaveLength(1)
    expect(rows[0].ViolationId).toBe('878554580')
    expect(rows[0].OffenderName).toBe('João da Silva')
    expect(rows[0].InfopenCode).toBe('12345')
    expect(rows[0].EstablishmentName).toBe('10ª Região - IPME 10')
    expect(rows[0].Duration).toBe('01:30:00')
    expect(rows[0].ViolationType).toBe('Área de inclusão')
    expect(rows[0].Solução).toBe('')
    expect(rows[0].Descrição).toBe('')
    expect(rows[0].Message).toBe('')
  })

  it('ignora linhas sem identificador de violação ou monitorado', () => {
    const result: SacExtractResult = {
      schema: ['id_violacao', 'id_monitorado'],
      dictionaries: { locations: {}, offenders: {}, violationTypes: {} },
      rows: [['', '2845402'], ['878554580', '']],
    }

    expect(mapViolations(result)).toHaveLength(0)
  })
})
