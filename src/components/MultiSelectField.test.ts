import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import MultiSelectField from './MultiSelectField.vue'
import type { SelectOption } from '../constants/operationOptions'

const options: SelectOption<string>[] = [
  { value: 'a', label: 'Alfa' },
  { value: 'b', label: 'Beta' },
  { value: 'c', label: 'Gama' },
]

describe('MultiSelectField', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('abre e fecha o painel com um único elemento raiz associado ao rótulo', async () => {
    const wrapper = mount(MultiSelectField, {
      props: { label: 'Regiões', options, modelValue: [] },
      attachTo: document.body,
    })

    expect(wrapper.element.tagName).toBe('DIV')
    const trigger = wrapper.get('button.select-trigger')
    const labelId = trigger.attributes('aria-labelledby')
    expect(labelId).toBeTruthy()
    expect(wrapper.get(`#${CSS.escape(labelId!)}`).text()).toBe('Regiões')

    expect(trigger.attributes('aria-expanded')).toBe('false')
    await trigger.trigger('click')
    expect(trigger.attributes('aria-expanded')).toBe('true')
  })

  it('filtra opções pela busca e emite a seleção', async () => {
    const wrapper = mount(MultiSelectField, {
      props: { label: 'Regiões', options, modelValue: [] },
      attachTo: document.body,
    })

    await wrapper.get('button.select-trigger').trigger('click')
    await wrapper.get('input[type="search"]').setValue('bet')

    const rows = wrapper.findAll('.option-row')
    expect(rows).toHaveLength(1)
    expect(rows[0]!.text()).toBe('Beta')

    await rows[0]!.get('input').setValue(true)
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([['b']])
  })

  it('fecha o painel com Escape e com clique fora', async () => {
    const wrapper = mount(MultiSelectField, {
      props: { label: 'Regiões', options, modelValue: [] },
      attachTo: document.body,
    })
    const trigger = wrapper.get('button.select-trigger')

    await trigger.trigger('click')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await wrapper.vm.$nextTick()
    expect(trigger.attributes('aria-expanded')).toBe('false')

    await trigger.trigger('click')
    document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await wrapper.vm.$nextTick()
    expect(trigger.attributes('aria-expanded')).toBe('false')
  })

  it('exibe o rótulo da seleção e permite limpar', async () => {
    const wrapper = mount(MultiSelectField, {
      props: { label: 'Regiões', options, modelValue: ['a', 'b'], emptyLabel: 'Todas as regiões' },
      attachTo: document.body,
    })

    expect(wrapper.get('.trigger-value').text()).toBe('2 selecionados')

    await wrapper.get('button.select-trigger').trigger('click')
    await wrapper.get('button.clear-button').trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([[]])
  })
})
