import { describe, expect, it } from 'vitest'
import {
  locationOptions,
  regionOptions,
  suspiciousCategoryOptions,
  suspiciousHandledStatusOptions,
  violationHistoryTypeOptions,
  violationTypeOptions,
} from './operationOptions'

describe('catálogos de filtros SAC24', () => {
  it('mantém os valores observados sem IDs duplicados', () => {
    expect(regionOptions).toHaveLength(11)
    expect(locationOptions).toHaveLength(92)
    expect(suspiciousCategoryOptions).toHaveLength(3)
    expect(suspiciousHandledStatusOptions.map((option) => option.value)).toEqual([false, null, true])
    expect(violationTypeOptions).toHaveLength(16)
    expect(violationHistoryTypeOptions).toHaveLength(18)

    expect(new Set(locationOptions.map((option) => option.value)).size).toBe(locationOptions.length)
    expect(locationOptions).toContainEqual({
      value: '6',
      label: '10ª Região - IPME 10',
      region: '10ª Região',
    })
    expect(locationOptions.every((location) => regionOptions.some((region) => region.value === location.region))).toBe(true)
  })
})
