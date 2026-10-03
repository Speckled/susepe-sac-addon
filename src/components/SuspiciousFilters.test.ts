import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import type { SuspiciousFilters as SuspiciousFilterValues } from '../types/addon'
import MultiSelectField from './MultiSelectField.vue'
import SuspiciousFilters from './SuspiciousFilters.vue'

const filters: SuspiciousFilterValues = {
  startDate: '2026-09-24',
  endDate: '2026-09-30',
  regions: [],
  locationIds: ['6'],
  categories: [],
  handledStatus: null,
}

describe('SuspiciousFilters', () => {
  it('mostra apenas estabelecimentos das regiões selecionadas', () => {
    const wrapper = mount(SuspiciousFilters, {
      props: { filters: { ...filters, regions: ['1ª Região'], locationIds: [] } },
    })
    const locationField = wrapper.findAllComponents(MultiSelectField)[1]
    const options = locationField.props('options')

    expect(options).toHaveLength(8)
    expect(options.every((option) => option.label.startsWith('1ª Região'))).toBe(true)
  })

  it('remove estabelecimentos incompatíveis quando as regiões mudam', () => {
    const wrapper = mount(SuspiciousFilters, { props: { filters } })
    const regionField = wrapper.findAllComponents(MultiSelectField)[0]

    regionField.vm.$emit('update:modelValue', ['1ª Região'])

    expect(wrapper.emitted('update')?.at(-1)?.[0]).toEqual({
      ...filters,
      regions: ['1ª Região'],
      locationIds: [],
    })
  })
})
