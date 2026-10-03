import { describe, expect, it } from 'vitest'
import { getLastSevenDayRange } from './dateRange'

describe('getLastSevenDayRange', () => {
  it('retorna sete dias corridos incluindo a data final', () => {
    expect(getLastSevenDayRange(new Date(2026, 8, 30, 21, 15))).toEqual({
      startDate: '2026-09-24',
      endDate: '2026-09-30',
    })
  })

  it('atravessa corretamente a mudança de mês', () => {
    expect(getLastSevenDayRange(new Date(2026, 9, 3))).toEqual({
      startDate: '2026-09-27',
      endDate: '2026-10-03',
    })
  })
})
