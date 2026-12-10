import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On, Register } from 'claude-code'
import { runCommand } from './command'

import { COMPACT, STANDARD, coloursOf } from '../hooks/theme'

// As in noun.test.ts: `$.mods` is reached from inside a consumer. Its command answers the theme's
// colours as JSON; its pane draws the theme's name and card fill, so a pick that redraws shows.
const probe: Register = on => {
  on('command.run', { command: 'ak-probe' }, async $ => ({ text: JSON.stringify(await $.mods.theme!()) }))

  on('ui.render', { component: 'Pane', requestId: 'ak-probe' }, async ($, e) => {
    const { Text } = $.ui.resolve(e)
    const colours = await $.mods.theme!()

    return <Text key="probe">{`${colours.name} ${colours.card.fill}`}</Text>
  })
}

const PLUGINS = [{ name: 'ak-probe', register: probe }]

const PANE = {
  plugin: 'ak-probe',
  component: 'Pane',
  requestId: 'ak-probe',
  surface: 'desktop',
  props: {
    title: 'Probe',
    isFocused: false,
    bodyColumns: 80,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

// The engine beneath the plugins: a store and the chat `S1`.
const engine = (on: On, store: Readonly<Record<string, unknown>> = {}) => {
  mock.store(on, store)
  on('session.id', () => ({ value: 'S1' }))
}

const colours = async ($: Engine) => JSON.parse((await runCommand($, 'ak-probe')).text ?? 'null')

test('coloursOf hands out the colours alone, as copies', () => {
  const handed = coloursOf(STANDARD)
  expect(handed).toEqual({ name: 'standard', rings: STANDARD.rings, text: STANDARD.text, card: STANDARD.card })
  handed.rings.ok.light = '#000000'
  handed.text.warn = '#000000'
  expect(STANDARD.rings.ok.light).not.toBe('#000000')
  expect(STANDARD.text.warn).not.toBe('#000000')
})

test('theme answers standard while none is picked', { plugins: PLUGINS }, async ($, on) => {
  engine(on)

  expect(await colours($)).toEqual(coloursOf(STANDARD))
})

test('theme answers compact once it is picked', { plugins: PLUGINS }, async ($, on) => {
  engine(on)

  await runCommand($, 'ak-mods', 'theme compact')
  expect(await colours($)).toEqual(coloursOf(COMPACT))
  // What a mod can tell apart: the card and the ring at rest differ from standard's.
  expect(COMPACT.card.fill).not.toBe(STANDARD.card.fill)
  expect(COMPACT.rings.ok).not.toEqual(STANDARD.rings.ok)
})

test('theme answers what another chat stored', { plugins: PLUGINS }, async ($, on) => {
  engine(on, { theme: 'compact' })

  expect(await colours($)).toEqual(coloursOf(COMPACT))
})

test('theme answers standard for a stored name no preset has', { plugins: PLUGINS }, async ($, on) => {
  engine(on, { theme: 'gone' })

  expect(await colours($)).toEqual(coloursOf(STANDARD))
})

test('a drawing that reads the theme redraws on a pick', { plugins: PLUGINS }, async ($, on) => {
  engine(on)

  const ui = await $.ui.mount(PANE)
  expect((await ui.findAll({ type: 'Text' })).map(one => one.text)).toEqual([`standard ${STANDARD.card.fill}`])
  await runCommand($, 'ak-mods', 'theme compact')
  expect((await ui.findAll({ type: 'Text' })).map(one => one.text)).toEqual([`compact ${COMPACT.card.fill}`])
  await ui.unmount()
})
