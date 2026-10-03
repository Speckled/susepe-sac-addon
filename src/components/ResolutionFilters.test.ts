import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import SuspiciousResolutionFilters from './SuspiciousResolutionFilters.vue'
import ViolationResolutionFilters from './ViolationResolutionFilters.vue'

describe('resolution instructions', () => {
  it('orienta a edição direta da aba Violações', () => {
    const wrapper = mount(ViolationResolutionFilters, {
      props: { filters: { action: 'justifyAndNotify' } },
    })

    expect(wrapper.text()).toContain('Na aba Violações, preencha diretamente as colunas')
    expect(wrapper.text()).toContain('Solução e Descrição')
  })

  it('orienta a edição direta da aba Jammers', () => {
    const wrapper = mount(SuspiciousResolutionFilters)

    expect(wrapper.text()).toContain('Na aba Jammers, selecione a Procedência')
    expect(wrapper.text()).toContain('preencha a Justificativa')
  })
})
