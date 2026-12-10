import { expect, test } from 'claude-code/testing'

import { ringSvg, toneProps } from '../hooks/band-render'
import { STANDARD, THEMES, themeOf } from '../hooks/theme'
import type { ModsTheme } from '../hooks/theme'

test('themeOf returns standard for undefined, 42, {}, null and an unknown name', () => {
  for (const value of [undefined, 42, {}, null, 'nope']) {
    expect(themeOf(value)).toBe(STANDARD)
  }
})

test('themeOf finds a preset by name', () => {
  expect(themeOf('standard')).toBe(STANDARD)
})

test('THEMES starts with standard and names are unique one-word values', () => {
  expect(THEMES[0]).toBe(STANDARD)
  const names = THEMES.map(theme => theme.name)
  for (const name of names) {
    expect(name).toMatch(/^[a-z]+$/)
  }
  expect(new Set(names).size).toBe(THEMES.length)
})

test("standard keeps today's props", () => {
  expect(toneProps('warn', 'desktop', STANDARD)).toEqual({ color: '#cd8f2d' })
  expect(toneProps('alert', 'terminal', STANDARD)).toEqual({ color: 'error', bold: true })
  const ring = ringSvg(50, 'ok', STANDARD)
  expect(ring).toContain('.f{stroke:#2b2a27}')
  expect(ring).toContain('.t{stroke:#d9d6cf}')
})

test('a theme reaches the ring and the tone', () => {
  const T: ModsTheme = {
    ...STANDARD,
    name: 'test',
    rings: { ...STANDARD.rings, ok: { light: '#111111', dark: '#222222' } },
    text: { ...STANDARD.text, warn: '#333333' },
  }
  const ring = ringSvg(50, 'ok', T)
  expect(ring).toContain('#111111')
  expect(ring).toContain('#222222')
  expect(toneProps('warn', 'desktop', T)).toEqual({ color: '#333333' })
  expect(toneProps('warn', 'terminal', T)).toEqual({ color: 'warning' })
})

test('every preset keeps terminal tones as theme keys', () => {
  for (const preset of THEMES) {
    for (const tone of ['ok', 'warn', 'alert', 'info', 'dim'] as const) {
      expect(toneProps(tone, 'terminal', preset)).toEqual(toneProps(tone, 'terminal', STANDARD))
    }
  }
})

test('every preset draws ok text in the text colour, so a band at rest stays quiet', () => {
  for (const preset of THEMES) {
    expect(toneProps('ok', 'desktop', preset)).toEqual({})
  }
})

test('the presets are standard and compact, in that order', () => {
  expect(THEMES.map(theme => theme.name)).toEqual(['standard', 'compact'])
})

test('no preset lets a card touch its own edge or the next card on the desktop', () => {
  for (const preset of THEMES) {
    expect(preset.density.cardPaddingY).not.toBe(0)
    expect(preset.density.cardGap).not.toBe(0)
  }
})
