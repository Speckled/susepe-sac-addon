import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import App from './App.vue'

describe('App', () => {
  it('oferece as extrações e as resoluções de violações e jammers', () => {
    const wrapper = mount(App)

    expect(wrapper.text()).toContain('Extração de Violações')
    expect(wrapper.text()).toContain('Extração de Jammers')
    expect(wrapper.text()).toContain('Resolução de Violações')
    expect(wrapper.text()).toContain('Resolução de Jammers')
    expect(wrapper.text()).toContain('05 fluxos')
    expect(wrapper.text()).toContain('Extração de Monitorados')
  })
})
