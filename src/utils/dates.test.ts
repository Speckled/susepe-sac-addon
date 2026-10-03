import { describe, expect, it } from 'vitest'
import { toSacTimestamp, daysBetween, formatDurationSeconds, durationBetween, normalizeSacDate } from './dates'

describe('dates', () => {
  describe('toSacTimestamp', () => {
    it('converte data local em timestamp SAC no início do dia', () => {
      expect(toSacTimestamp('2026-09-30', false)).toBe('2026-09-30 00:00:00')
    })

    it('converte data local em timestamp SAC no fim do dia', () => {
      expect(toSacTimestamp('2026-09-30', true)).toBe('2026-09-30 23:59:59')
    })
  })

  describe('daysBetween', () => {
    it('calcula diferença em dias', () => {
      expect(daysBetween('2026-09-20', '2026-09-30')).toBe(10)
      expect(daysBetween('2026-09-30', '2026-09-30')).toBe(0)
    })
  })

  describe('formatDurationSeconds', () => {
    it('formata segundos em HH:MM:SS', () => {
      expect(formatDurationSeconds(3661)).toBe('01:01:01')
      expect(formatDurationSeconds(0)).toBe('')
    })
  })

  describe('durationBetween', () => {
    it('calcula duração entre timestamps SAC', () => {
      expect(durationBetween('2026-09-30 10:00:00', '2026-09-30 12:30:45')).toBe('02:30:45')
    })
  })

  describe('normalizeSacDate', () => {
    it('mantém timestamp SAC já formatado', () => {
      expect(normalizeSacDate('2026-09-30 12:00:00')).toBe('2026-09-30 12:00:00')
    })

    it('retorna string vazia para valores inválidos', () => {
      expect(normalizeSacDate(null)).toBe('')
      expect(normalizeSacDate(123)).toBe('')
    })
  })
})
