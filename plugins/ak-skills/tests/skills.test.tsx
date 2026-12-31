import { expect, mock, test } from 'claude-code/testing'
import type { EngineInterface, On, Register } from 'claude-code'
import type { Engine } from 'claude-code/testing'

const T = new Date(2026, 10, 1, 9, 5).getTime()

// The chat's id: a test moves it on as a /clear does.
const chat = { id: 'S1' }

// The commands the mod registered in the current test.
const registered: { name: string; isImmediate: boolean }[] = []

// The engine beneath the plugin: the clock, the store, the toasts and the panes opened.
const engine = (on: On, stored: Record<string, unknown> = {}, lang = 'en_US.UTF-8') => {
  const clock = mock.clock(on, { now: T })
  on('store.get', (_, e) => ({ value: stored[e.key] }))
  on('store.set', (_, e) => {
    stored[e.key] = JSON.parse(JSON.stringify(e.value))

    return { value: undefined }
  })
  mock.env(on, { LANG: lang })
  chat.id = 'S1'
  const toasts: string[] = []
  const opened: string[] = []
  const closed: string[] = []
  on('session.id', () => ({ value: chat.id }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  registered.length = 0
  on('command.register', (_, e) => {
    registered.push({ name: e.name, isImmediate: e.immediate === true })

    return { value: { command: e.name } }
  })
  on('ui.toast', (_, e) => {
    toasts.push(e.text)

    return { value: undefined }
  })
  on('ui.open', (_, e) => {
    opened.push(e.id)

    return { value: { isPlaced: true } }
  })
  on('ui.close', (_, e) => {
    closed.push(e.id)

    return { value: undefined }
  })
  on('ui.invalidate', () => ({ value: undefined }))
  on('prompt.submit', (_, e) => ({ text: e.text, context: e.context }))
  // The Skill tool answers each call; a skill named 'broken' fails.
  on('tool.call', (_, e) => (e.tool === 'Skill' && (e as { skill?: string }).skill === 'broken' ? { deny: 'no such skill' } : { result: 'Launching skill' }) as never)
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  // The commands the typeahead lists: a user skill, a plugin skill, this mod's command, a built-in.
  on('command.list', () => ({
    value: [
      { name: 'alpha', description: 'A skill', source: 'user' },
      { name: 'demo:beta', description: 'A plugin skill', source: 'plugin', plugin: 'demo' },
      { name: 'skill-log', description: 'This mod', source: 'plugin', plugin: 'ak-skills' },
      { name: 'clear', description: 'Built in', source: 'builtin' },
    ],
  }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })

  return { clock, toasts, opened, closed, stored }
}

type Segment = Parameters<EngineInterface['mods']['segment']>[0]
const SEGMENT = 'segment '

// ak-mods cannot be loaded here, so a plugin above the mod stands in for it: declaring switches
// the mod on, and each published segment comes out as a toast.
const owner: Register = on => {
  on('engine.create', async ($, e, next) => {
    const built = await next(e)
    const set = async ({ name, on: isOn }: { name: string; on: boolean }) => {
      const held = await built.state.get({ plugin: 'ak-mods', key: 'on' })
      await built.state.set({ plugin: 'ak-mods', key: 'on' }, { ...held.value, [name]: isOn })
    }

    return {
      ...built,
      mods: {
        declare: async ({ name }: { name: string }) => {
          await set({ name, on: true })

          return true
        },
        isOn: async ({ name }: { name: string }) => (await built.state.get({ plugin: 'ak-mods', key: 'on' })).value?.[name] === true,
        set,
        setStandard: async () => {},
        move: async () => {},
        resetOrder: async () => {},
        isOrderMoved: async () => false,
        list: async () => [],
        segment: async (segment: Segment) => {
          await built.ui.toast('segment ' + JSON.stringify(segment ?? null))
        },
      },
    }
  })
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'stand-in', description: 'Controls the ak-mods stand-in', immediate: true })

    return next(e)
  })
  on('command.run', { command: 'stand-in' }, async ($, e) => {
    await $.mods.set({ name: 'ak-skills', on: e.args === 'on' })

    return {}
  })
}

const OWNED = { plugins: [{ name: 'ak-mods', tier: 'user', register: owner }] } as const


const segments = (toasts: string[]): (Segment | null)[] => toasts.filter(t => t.startsWith(SEGMENT)).map(t => JSON.parse(t.slice(SEGMENT.length)))
const lastSegment = (toasts: string[]) => segments(toasts).at(-1)

const start = ($: Engine) => $.session.start({ cwd: '/', surface: null, isInteractive: false })
const run = ($: Engine, command: string, args = '') =>
  $.command.run({ command, args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } })
const submit = ($: Engine, text = 'go on') => $.prompt.submit({ text, wait: false, origin: { kind: 'composer' } })
const turns = { n: 0 }
const turnStart = ($: Engine, agentId?: string) => $.turn.start({ turnId: `T${++turns.n}`, text: 'go on', ...(agentId !== undefined ? { agentId } : {}) } as never)
const turnEnd = ($: Engine, agentId?: string) =>
  $.turn.complete({ turnId: `T${turns.n}`, reason: 'answer', answer: 'done', durationMs: 1, isAborted: false, ...(agentId !== undefined ? { agentId } : {}) } as never)
// Claude runs a skill through the Skill tool.
const skill = ($: Engine, name: string) => $.tool.call({ tool: 'Skill', skill: name } as never)
// The person types a slash command, as the engine raises it.
const typed = ($: Engine, name: string) => $.prompt.submit({ text: `/${name}`, command: { name, args: '' }, wait: false, origin: { kind: 'composer' } } as never)

const PANE = {
  plugin: 'ak-skills',
  component: 'Pane',
  requestId: 'ak-skills',
  surface: 'desktop',
  props: { title: 'Skills', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const

const texts = async (ui: { findAll: (q: { type: 'Text' }) => Promise<{ text?: string }[]> }) => (await ui.findAll({ type: 'Text' })).map(t => t.text)

test('the commands run while a turn is in flight', OWNED, async ($, on) => {
  engine(on)
  await start($)
  const immediate = registered.filter(one => one.isImmediate).map(one => one.name)
  for (const name of ['skill-log']) expect(immediate).toContain(name)
})

test('counts the skills Claude runs and marks those of the current prompt', OWNED, async ($, on) => {
  const { clock } = engine(on)
  await start($)
  await turnStart($)
  await skill($, 'demo:alpha')
  await skill($, 'beta')
  await skill($, 'broken')
  await turnEnd($)
  await turnStart($)
  await skill($, 'demo:alpha')
  // A subagent's turn moves nothing on.
  await turnStart($, 'agent-1')
  await turnEnd($, 'agent-1')
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  const shown = await texts(ui)
  expect(shown).toContain('2 skills · 3 uses')
  expect(shown).toContain('×2')
  expect(shown).toContain('×1')
  expect(shown).toContain('demo')
  expect(shown).toContain('09:05')
  // The row's mark is a dot, the legend under the list says what it means.
  expect(shown.filter(text => text === '●')).toHaveLength(2)
  expect(shown).toContain('● this prompt')
  expect((await ui.find({ type: 'Text', text: 'alpha' }))?.props.bold).toBe(true)
  expect((await ui.find({ type: 'Text', text: 'beta' }))?.props.bold).not.toBe(true)
  expect(shown.find(text => text?.startsWith('broken'))).toBeUndefined()
  await ui.unmount()
})

test('a skill typed as /name counts when its turn starts; other commands never count', OWNED, async ($, on) => {
  const { clock } = engine(on)
  await start($)
  await typed($, 'alpha')
  await turnStart($)
  await turnEnd($)
  await typed($, 'demo:beta')
  await turnStart($)
  await turnEnd($)
  // This mod's command, a built-in and an unknown command start no count, and a command that
  // starts no turn is dropped by the next prompt.
  await typed($, 'skill-log')
  await typed($, 'clear')
  await typed($, 'nowhere')
  await turnStart($)
  await turnEnd($)
  await typed($, 'alpha')
  await submit($)
  await turnStart($)
  await turnEnd($)
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  const shown = await texts(ui)
  expect(shown).toContain('2 skills · 2 uses')
  expect(shown).toContain('user')
  expect(shown).toContain('demo')
  expect(shown.find(text => text?.startsWith('beta'))).toBe('beta')
  await ui.unmount()
})

test('a typed skill keeps its mark until the next turn, also across a command that starts no turn', OWNED, async ($, on) => {
  const { clock } = engine(on)
  await start($)
  await typed($, 'alpha')
  await turnStart($)
  await turnEnd($)
  await run($, 'skill-log')
  await typed($, 'skill-log')
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  expect((await ui.find({ type: 'Text', text: 'alpha' }))?.props.bold).toBe(true)
  expect(await texts(ui)).toContain('● this prompt')
  await ui.unmount()
  await submit($)
  await turnStart($)
  await clock.settle()
  const later = await $.ui.mount(PANE)
  expect((await later.find({ type: 'Text', text: 'alpha' }))?.props.bold).not.toBe(true)
  expect(await texts(later)).not.toContain('● this prompt')
  await later.unmount()
})

test('the segment stays in the Mods pane until the band is turned on', OWNED, async ($, on) => {
  const { clock, toasts, stored } = engine(on)
  await start($)
  await clock.settle()
  expect(lastSegment(toasts)).toMatchObject({ text: 'No skills yet', isPaneOnly: true })
  await skill($, 'alpha')
  await clock.settle()
  expect(lastSegment(toasts)).toMatchObject({ text: '1 skill · 1 use', isPaneOnly: true })
  const reply = await run($, 'skill-log', 'band on')
  await clock.settle()
  expect(reply.text).toBe('Skills show in the band.')
  expect(stored.settings).toEqual({ isInBand: true })
  expect(lastSegment(toasts)).toMatchObject({ text: '↯ 1 use · alpha', compact: { text: '↯1' } })
  expect(lastSegment(toasts)?.rich?.[0]).toEqual({ text: '↯', icon: 'zap' })
  expect(lastSegment(toasts)?.detail).toBe('1 skill · last 09:05')
  expect(lastSegment(toasts)?.isPaneOnly).toBeUndefined()
})

test('in the band, no use yet reads as a dim zero in the same shape', OWNED, async ($, on) => {
  const { clock, toasts } = engine(on, { settings: { isInBand: true } })
  await start($)
  await clock.settle()
  expect(lastSegment(toasts)).toMatchObject({ text: '↯ 0 uses', tone: 'dim', detail: 'No skills yet', compact: { text: '↯0' } })
  expect(lastSegment(toasts)?.rich).toEqual([{ text: '↯', icon: 'zap' }, { text: ' 0' }, { text: ' uses', tone: 'dim' }])
  expect(lastSegment(toasts)?.isPaneOnly).toBeUndefined()
})

test('the pane switch puts the mod in the band and takes it out again', OWNED, async ($, on) => {
  const { clock, toasts, stored } = engine(on)
  await start($)
  await skill($, 'alpha')
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  expect((await ui.find({ key: 'band' }))?.text).toBe('off')
  await ui.press({ key: 'band' })
  await clock.settle()
  expect(stored.settings).toEqual({ isInBand: true })
  expect((await ui.find({ key: 'band' }))?.text).toBe('on')
  expect(lastSegment(toasts)?.isPaneOnly).toBeUndefined()
  await ui.press({ key: 'band' })
  await clock.settle()
  expect(lastSegment(toasts)?.isPaneOnly).toBe(true)
  await ui.unmount()
})

test('/skill-log opens and closes the pane, and a /clear starts an empty log', OWNED, async ($, on) => {
  const { clock, opened, closed } = engine(on)
  await start($)
  await skill($, 'alpha')
  await run($, 'skill-log')
  await run($, 'skill-log')
  expect(opened).toEqual(['ak-skills'])
  expect(closed).toEqual(['ak-skills'])
  expect((await run($, 'skill-log', 'nonsense')).text).toBe('Usage: /skill-log, /skill-log show, /skill-log band on|off')
  chat.id = 'S2'
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  expect(await texts(ui)).toContain('No skill used yet in this session.')
  await ui.unmount()
})

test('switched off, the mod counts nothing and draws no pane', OWNED, async ($, on) => {
  const { clock } = engine(on)
  await start($)
  await run($, 'stand-in', 'off')
  await skill($, 'alpha')
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  expect(await texts(ui)).toEqual(['engine'])
  await ui.unmount()
  await run($, 'stand-in', 'on')
  await clock.settle()
  const again = await $.ui.mount(PANE)
  expect(await texts(again)).toContain('No skill used yet in this session.')
  await again.unmount()
})

test('a narrow pane keeps the plugin, on a line under the name', OWNED, async ($, on) => {
  const { clock } = engine(on)
  await start($)
  await skill($, 'demo:alpha')
  await clock.settle()
  const wide = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns: 36 } })
  expect(await texts(wide)).toContain('demo')
  await wide.unmount()
  const narrow = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns: 24 } })
  const shown = await texts(narrow)
  expect(shown).toContain('alpha')
  expect(shown).toContain('×1')
  expect(shown).toContain('09:05')
  expect(shown).toContain('demo')
  await narrow.unmount()
})

test('a turn that ends while the mod is off does not stay running', OWNED, async ($, on) => {
  const { clock } = engine(on)
  await start($)
  await turnStart($)
  await run($, 'stand-in', 'off')
  await turnEnd($)
  await run($, 'stand-in', 'on')
  // Between turns a skill counts for the next one, so it is not marked yet.
  await skill($, 'alpha')
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  expect(await texts(ui)).not.toContain('● this prompt')
  await ui.unmount()
})

test('the texts come in German', OWNED, async ($, on) => {
  const { clock } = engine(on, {}, 'de_DE.UTF-8')
  await start($)
  await skill($, 'alpha')
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  const shown = await texts(ui)
  expect(shown).toContain('Verwendet')
  expect(shown).toContain('1 Skill · 1 Aufruf')
  expect((await ui.find({ key: 'band' }))?.text).toBe('aus')
  await ui.unmount()
})

test('without ak-mods the mod runs on and draws its own band once turned on', async ($, on) => {
  const { clock } = engine(on, { settings: { isInBand: true } })
  await start($)
  await skill($, 'alpha')
  await clock.settle()
  const band = await $.ui.mount({ plugin: 'ak-skills', component: 'AbovePrompt', surface: 'terminal', props: {} } as never)
  expect(await texts(band)).toContain('↯ 1 use · alpha')
  await band.unmount()
})
