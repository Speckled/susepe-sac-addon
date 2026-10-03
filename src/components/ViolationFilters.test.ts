import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import type { ViolationFilters as ViolationFilterValues } from '../types/addon'
import ViolationFilters from './ViolationFilters.vue'

const filters: ViolationFilterValues = {
  startDate: '2026-09-24',
  endDate: '2026-09-30',
  regions: [],
  locationIds: [],
  violationTypes: [],
  historyType: 'allViolations',
  minDurationSeconds: null,
  maxDurationSeconds: null,
}

describe('ViolationFilters', () => {
  it('emite atualização ao selecionar duração mínima e máxima', async () => {
    const wrapper = mount(ViolationFilters, { props: { filters } })
    const selects = wrapper.findAll('select')
    // historyType is selects[0], minDuration is selects[1], maxDuration is selects[2]
    const minSelect = selects[1]
    const maxSelect = selects[2]

    await minSelect.setValue('300')
    expect(wrapper.emitted('update')?.at(-1)?.[0]).toMatchObject({
      minDurationSeconds: 300,
    })

    await maxSelect.setValue('1800')
    expect(wrapper.emitted('update')?.at(-1)?.[0]).toMatchObject({
      maxDurationSeconds: 1800,
    })

    await minSelect.setValue('')
    expect(wrapper.emitted('update')?.at(-1)?.[0]).toMatchObject({
      minDurationSeconds: null,
    })
  })

  it('exibe erro de validação quando duração mínima é maior que a máxima', () => {
    const wrapper = mount(ViolationFilters, {
      props: {
        filters: { ...filters, minDurationSeconds: 1800, maxDurationSeconds: 300 },
      },
    })

    expect(wrapper.text()).toContain('A duração mínima não pode ser maior que a duração máxima.')
    const minSelect = wrapper.findAll('select')[1]
    expect(minSelect.attributes('aria-invalid')).toBe('true')
  })

  it('não exibe erro quando durações são válidas ou nulas', () => {
    const wrapper = mount(ViolationFilters, {
      props: {
        filters: { ...filters, minDurationSeconds: 300, maxDurationSeconds: 1800 },
      },
    })

    expect(wrapper.text()).not.toContain('A duração mínima não pode ser maior que a duração máxima.')
  })
})
