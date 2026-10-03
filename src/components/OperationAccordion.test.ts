import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import OperationAccordion from './OperationAccordion.vue'
import type { OperationState } from '../types/addon'

const operation: OperationState = {
  id: 'violations',
  status: 'idle',
  scenario: 'success',
  filters: {
    startDate: '2026-09-24',
    endDate: '2026-09-30',
    regions: [],
    locationIds: [],
    violationTypes: [],
    historyType: 'allViolations',
    minDurationSeconds: null,
    maxDurationSeconds: null,
  },
  progress: null,
  summary: null,
  error: null,
}

describe('OperationAccordion', () => {
  it('expõe a operação e respeita o bloqueio dos pré-requisitos', async () => {
    const wrapper = mount(OperationAccordion, {
      slots: { default: '<p>Filtros simulados</p>' },
      props: {
        operation,
        title: 'Extração de Violações',
        description: 'Extrair registros',
        index: '01',
        disabled: true,
        disabledHint: 'Entre com o Google.',
        activeOperation: false,
        showScenario: false,
      },
    })

    expect(wrapper.text()).toContain('Extração de Violações')
    expect(wrapper.text()).toContain('Entre com o Google.')
    expect(wrapper.get('button.execute-button').attributes('disabled')).toBeDefined()

    await wrapper.get('button.execute-button').trigger('click')
    expect(wrapper.emitted('execute')).toBeUndefined()
  })

  it('emite a execução quando a operação está liberada', async () => {
    const wrapper = mount(OperationAccordion, {
      props: {
        operation,
        title: 'Extração de Violações',
        description: 'Extrair registros',
        index: '01',
        disabled: false,
        disabledHint: null,
        activeOperation: false,
        showScenario: false,
      },
    })

    await wrapper.get('button.execute-button').trigger('click')
    expect(wrapper.emitted('execute')).toHaveLength(1)
    expect(wrapper.get('button.execute-button').text()).toBe('Executar extração')
  })
})
