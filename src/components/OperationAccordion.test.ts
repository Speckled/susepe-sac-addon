import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import OperationAccordion from './OperationAccordion.vue'
import type { MockScenario, OperationState, OperationStatus } from '../types/addon'

function createOperation(overrides: Partial<OperationState> = {}): OperationState {
  return {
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
    ...overrides,
  }
}

const baseProps = {
  title: 'Extração de Violações',
  description: 'Extrair registros',
  index: '01',
  disabled: false,
  disabledHint: null,
  activeOperation: false,
  showScenario: false,
}

describe('OperationAccordion', () => {
  it('expõe a operação e respeita o bloqueio dos pré-requisitos', async () => {
    const wrapper = mount(OperationAccordion, {
      slots: { default: '<p>Filtros simulados</p>' },
      props: {
        ...baseProps,
        operation: createOperation(),
        disabled: true,
        disabledHint: 'Entre com o Google.',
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
        ...baseProps,
        operation: createOperation(),
      },
    })

    await wrapper.get('button.execute-button').trigger('click')
    expect(wrapper.emitted('execute')).toHaveLength(1)
    expect(wrapper.get('button.execute-button').text()).toBe('Executar extração')
  })

  it('distingue o estado vazio do estado inicial no selo de status', () => {
    const wrapper = mount(OperationAccordion, {
      props: {
        ...baseProps,
        operation: createOperation({ status: 'empty' }),
      },
    })

    expect(wrapper.get('.operation-state').text()).toBe('SEM DADOS')
    expect(wrapper.get('.operation-state').attributes('data-state')).toBe('empty')
  })

  it.each<OperationStatus>(['idle', 'running', 'success', 'empty', 'error'])(
    'exibe o rótulo correto para o status %s',
    (status) => {
      const labels: Record<OperationStatus, string> = {
        idle: 'PRONTO',
        running: 'EM CURSO',
        success: 'CONCLUÍDO',
        empty: 'SEM DADOS',
        error: 'FALHA',
      }
      const wrapper = mount(OperationAccordion, {
        props: {
          ...baseProps,
          operation: createOperation({ status }),
        },
      })
      expect(wrapper.get('.operation-state').text()).toBe(labels[status])
    },
  )

  it('desabilita o cenário de desenvolvimento enquanto a operação está em curso', () => {
    const wrapper = mount(OperationAccordion, {
      props: {
        ...baseProps,
        showScenario: true,
        activeOperation: true,
        operation: createOperation({ status: 'running' }),
      },
    })

    expect(wrapper.get('.scenario-field select').attributes('disabled')).toBeDefined()
  })

  it('abre automaticamente o cartão quando a operação inicia ou falha', async () => {
    const wrapper = mount(OperationAccordion, {
      props: {
        ...baseProps,
        open: false,
        operation: createOperation(),
      },
    })

    expect(wrapper.get('.operation-heading').attributes('aria-expanded')).toBe('false')

    await wrapper.setProps({ operation: createOperation({ status: 'running' }) })
    expect(wrapper.get('.operation-heading').attributes('aria-expanded')).toBe('true')

    await wrapper.setProps({ operation: createOperation({ status: 'idle' }) })
    await wrapper.setProps({ operation: createOperation({ status: 'error', error: 'Falhou' }) })
    expect(wrapper.get('.operation-heading').attributes('aria-expanded')).toBe('true')
  })

  it('emite update:open ao alternar o cabeçalho', async () => {
    const wrapper = mount(OperationAccordion, {
      props: {
        ...baseProps,
        open: false,
        operation: createOperation(),
      },
    })

    await wrapper.get('.operation-heading').trigger('click')
    expect(wrapper.emitted('update:open')).toEqual([[true]])
  })

  it('permanece com o cenário selecionado ao falhar a atualização', async () => {
    const wrapper = mount(OperationAccordion, {
      props: {
        ...baseProps,
        showScenario: true,
        operation: createOperation({ scenario: 'empty' }),
      },
    })

    const select = wrapper.get('.scenario-field select').element as HTMLSelectElement
    expect(select.value).toBe('empty')

    await wrapper.get('.scenario-field select').setValue('partial-failure')
    expect(wrapper.emitted('updateScenario')?.[0]).toEqual(['partial-failure' satisfies MockScenario])
  })
})
