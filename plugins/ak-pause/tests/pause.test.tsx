import { expect, mock, test } from 'claude-code/testing'
import type { EngineInterface, On, PromptEditInput, Register } from 'claude-code'
import type { Engine } from 'claude-code/testing'

import type { Block } from '../hooks/block'

// A local morning: no late hint.
const T = new Date(2026, 9, 29, 9, 0).getTime()
const MIN = 60_000

// A block that started `minutes` ago, with an input a minute ago.
const running = (minutes: number, now = T): Block => ({
  lastActive: now - MIN,
  blockStart: now - minutes * MIN,
  waterSince: now - MIN,
  day: { date: '2026-10-29', breaks: 0, longest: 0 },
})

// The commands the mod registered in the current test.
const registered: { name: string; isImmediate: boolean }[] = []

// The engine beneath the plugin: the clock, the store the sessions share (its writes counted, a
// read that fails on demand), the toasts, the notifications and the system's last input. Without
// `system.lastInput`, `ioreg` is missing, as on Linux and Windows. During `system.sleep` the Mac
// sleeps and each tick is a dark wake: the idle time stands still, as `ioreg` counts it, and the
// last wake is now.
const engine = (on: On, stored: Record<string, unknown> = {}, { isFailing = false } = {}) => {
  const clock = mock.clock(on, { now: T })
  // The texts are German: the strings the spec fixes.
  mock.env(on, { LANG: 'de_DE.UTF-8' })
  const toasts: string[] = []
  const notes: string[] = []
  const writes: unknown[] = []
  const reads: string[] = []
  const system: { lastInput?: number; sleep?: { from: number; to: number }; asks: number } = { asks: 0 }
  const ran = (stdout: string) => ({
    value: { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
  })
  on('process.run', (_, e) => {
    const now = clock.now()
    const { sleep } = system
    if (e.argv[0] === 'sysctl') {
      const woke = sleep === undefined || now < sleep.from ? T - 24 * 60 * MIN : Math.min(now, sleep.to)

      return ran(`{ sec = ${Math.floor(woke / 1000)}, usec = ${(woke % 1000) * 1000} }\n`)
    }
    if (e.argv[0] !== 'ioreg') throw new Error('unexpected call')
    system.asks += 1
    if (system.lastInput === undefined) throw new Error('spawn ioreg ENOENT')
    const { lastInput } = system
    const slept = sleep === undefined ? 0 : Math.max(0, Math.min(now, sleep.to) - Math.max(lastInput, sleep.from))

    return ran(`"HIDIdleTime" = ${(now - lastInput - slept) * 1_000_000}\n`)
  })
  on('store.get', (_, e) => {
    reads.push(e.key)
    if (isFailing) throw new Error('no store')

    return { value: stored[e.key] }
  })
  on('store.set', (_, e) => {
    stored[e.key] = JSON.parse(JSON.stringify(e.value))
    writes.push(stored[e.key])

    return { value: undefined }
  })
  on('ui.toast', (_, e) => {
    toasts.push(e.text)

    return { value: undefined }
  })
  on('ui.notify', (_, e) => {
    notes.push(e.text)

    return { value: { isSent: true, channel: 'kitty' } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  registered.length = 0
  on('command.register', (_, e) => {
    registered.push({ name: e.name, isImmediate: e.immediate === true })

    return { value: { command: e.name } }
  })
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('prompt.edit', (_, e) => ({ text: e.text + e.inputText, cursor: e.start + e.inputText.length }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: 'hi' }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })

  return { clock, toasts, notes, writes, reads, stored, system }
}

type Segment = Parameters<EngineInterface['mods']['segment']>[0]

const SEGMENT = 'segment '

// ak-mods cannot be loaded here, so a plugin above the mod stands in for it, as in ak-ci's
// tests: declaring switches the mod on, and each published segment comes out as a toast.
const owner: Register = on => {
  // Between `hold` and `release` a segment call resolves without being stored, as inside the call
  // ak-mods makes when its band's button runs a command.
  let isPressing = false
  // The details of every declare, newest last; `stand-in declares` prints them.
  const declares: string[] = []
  on('engine.create', async ($, e, next) => {
    const built = await next(e)
    const set = async ({ name, on: isOn }: { name: string; on: boolean }) => {
      const held = await built.state.get({ plugin: 'ak-mods', key: 'on' })
      await built.state.set({ plugin: 'ak-mods', key: 'on' }, { ...held.value, [name]: isOn })
      if (!isOn) await built.ui.toast('segment null')
    }

    return {
      ...built,
      mods: {
        declare: async ({ name, details }: { name: string; details: string }) => {
          declares.push(details)
          await set({ name, on: true })

          return true
        },
        isOn: async ({ name }: { name: string }) =>
          (await built.state.get({ plugin: 'ak-mods', key: 'on' })).value?.[name] === true,
        set,
        setStandard: async () => {},
        move: async () => {},
        resetOrder: async () => {},
        isOrderMoved: async () => false,
        list: async () => [],
        segment: async (segment: Segment) => {
          if (isPressing) return
          await built.ui.toast('segment ' + JSON.stringify(typeof segment?.text === 'string' ? segment : null))
        },
      },
    }
  })

  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'stand-in', description: 'Controls the ak-mods stand-in', immediate: true })

    return next(e)
  })
  on('command.run', { command: 'stand-in' }, async ($, e) => {
    if (e.args === 'declares') return { text: JSON.stringify(declares) }
    if (e.args === 'hold' || e.args === 'release') {
      isPressing = e.args === 'hold'

      return {}
    }
    await $.mods.set({ name: 'ak-pause', on: e.args === 'on' })

    return {}
  })
}

const OWNED = { plugins: [{ name: 'ak-mods', tier: 'user', register: owner }] } as const

const segments = (toasts: string[]): Segment[] =>
  toasts.filter(t => t.startsWith(SEGMENT)).map(t => JSON.parse(t.slice(SEGMENT.length)) ?? undefined)
const plain = (toasts: string[]) => toasts.filter(t => !t.startsWith(SEGMENT))
const last = (toasts: string[]) => segments(toasts).at(-1)?.text

const start = ($: Engine) => $.session.start({ cwd: '/', surface: null, isInteractive: false })
const submit = ($: Engine, kind: 'composer' | 'sdk' | 'task-notification' | 'scheduled-trigger' = 'composer') =>
  $.prompt.submit({ text: 'weiter', wait: false, origin: { kind } })
// The kit raises `prompt.edit` as the composer does, but its `Engine` type does not list the event.
type Edit = { edit: (e: PromptEditInput) => Promise<unknown> }
const type = ($: Engine) =>
  ($.prompt as unknown as Edit).edit({ origin: { kind: 'composer' }, text: '', cursor: 0, start: 0, end: 0, inputText: 'a' })
const begin = ($: Engine, agentId?: string) => $.turn.start({ text: 'los', turnId: 'T1', ...(agentId ? { agentId } : {}) })
const turn = ($: Engine, agentId?: string) =>
  $.turn.complete({ turnId: 'T1', reason: 'answer', answer: 'hi', durationMs: 1, isAborted: false, ...(agentId ? { agentId } : {}) })
const run = ($: Engine, command: string, args = '') =>
  $.command.run({ command, args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } })

test('the commands run while a turn is in flight', OWNED, async ($, on) => {
  engine(on)
  await start($)
  const immediate = registered.filter(one => one.isImmediate).map(one => one.name)
  for (const name of ['pause-drink', 'pause-set']) expect(immediate).toContain(name)
})

test('an input starts the count', OWNED, async ($, on) => {
  const { clock, toasts } = engine(on)
  await start($)
  await submit($)
  await clock.advance(9 * MIN)
  await submit($)
  await clock.advance(9 * MIN)
  await submit($)
  await clock.advance(5 * MIN)
  expect(last(toasts)).toBe('23 min am Stück')
  expect(segments(toasts).at(-1)?.card?.[0]).toEqual({ label: 'Am Stück seit', value: '09:00' })
})

test("another session's activity continues the block", OWNED, async ($, on) => {
  const { clock, toasts } = engine(on, { block: { ...running(30), lastActive: T - 2 * MIN } })
  await start($)
  await submit($)
  await clock.settle()
  expect(last(toasts)).toBe('30 min am Stück')
})

test('the tick shows the break without input', OWNED, async ($, on) => {
  const { clock, toasts, writes } = engine(on)
  await start($)
  await submit($)
  expect(writes.length).toBe(1)
  await clock.advance(9 * MIN)
  expect(last(toasts)).toBe('9 min am Stück')
  await clock.advance(MIN)
  expect(last(toasts)).toBe('Pause')
  expect(writes.length).toBe(1)
})

test('typing writes at most once a minute', OWNED, async ($, on) => {
  const { clock, writes, reads } = engine(on)
  await start($)
  await type($)
  await clock.advance(10_000)
  const before = reads.length
  await type($)
  // Within the minute a keystroke touches no store.
  expect(reads.length).toBe(before)
  await clock.advance(10_000)
  await type($)
  expect(writes.length).toBe(1)
  await clock.advance(41_000)
  await type($)
  expect(writes.length).toBe(2)
})

test('drinking clears the water hint', OWNED, async ($, on) => {
  const { clock, toasts } = engine(on, { block: { ...running(40), waterSince: T - 40 * MIN } })
  await start($)
  await submit($)
  await clock.advance(6 * MIN)
  expect(last(toasts)).toBe('46 min am Stück Wasser')
  expect(segments(toasts).at(-1)?.button).toEqual({ label: 'Getrunken', command: 'pause-drink' })
  // Pressed in the band: the command runs inside ak-mods' call, where a publish is lost.
  await run($, 'stand-in', 'hold')
  await run($, 'pause-drink')
  await run($, 'stand-in', 'release')
  await clock.settle()
  expect(last(toasts)).toBe('46 min am Stück')
})

test('one toast per block', OWNED, async ($, on) => {
  const { clock, toasts, stored } = engine(on, { block: running(61) })
  await start($)
  await turn($)
  await turn($)
  await clock.settle()
  expect(plain(toasts)).toEqual(['1 h 01 am Stück. Guter Moment für eine Pause.'])

  // A later block, after a break, gets its own.
  await clock.advance(30 * MIN)
  stored.block = running(60, T + 30 * MIN)
  await turn($)
  await clock.settle()
  expect(plain(toasts)).toEqual(['1 h 01 am Stück. Guter Moment für eine Pause.', '1 h 00 am Stück. Guter Moment für eine Pause.'])
})

test('a long turn notifies', OWNED, async ($, on) => {
  const { clock, toasts, notes } = engine(on, { block: running(51) })
  await start($)
  await begin($)
  await clock.advance(3 * MIN)
  expect(notes).toEqual(['Claude arbeitet noch. 54 min am Stück: guter Moment für eine Pause.'])
  await clock.advance(7 * MIN)
  await submit($)
  await turn($)
  await clock.settle()
  expect(plain(toasts)).toEqual([])
})

test('no notification for a short or a subagent turn', OWNED, async ($, on) => {
  const { clock, notes } = engine(on, { block: running(51) })
  await start($)
  await begin($)
  await clock.advance(MIN)
  await turn($)
  await clock.advance(3 * MIN)
  await begin($, 'A1')
  await clock.advance(3 * MIN)
  expect(notes).toEqual([])
})

test('switched off means quiet', OWNED, async ($, on) => {
  const { clock, toasts, notes } = engine(on, { block: running(61) })
  await start($)
  await clock.settle()
  await run($, 'stand-in', 'off')
  await clock.settle()
  const shown = segments(toasts).length
  await begin($)
  await clock.advance(5 * MIN)
  await turn($)
  await clock.settle()
  expect(segments(toasts).length).toBe(shown)
  expect(plain(toasts)).toEqual([])
  expect(notes).toEqual([])

  await run($, 'stand-in', 'on')
  await clock.settle()
  expect(segments(toasts).length).toBeGreaterThan(shown)
})

test('an unreadable store shows nothing', OWNED, async ($, on) => {
  const { clock, toasts, writes } = engine(on, {}, { isFailing: true })
  await start($)
  await submit($)
  await clock.advance(2 * MIN)
  expect(segments(toasts).filter(one => one !== undefined)).toEqual([])
  expect(writes).toEqual([])
})

test('without ak-mods the own band shows the segment', async ($, on) => {
  const { clock } = engine(on, { block: running(22) })
  await start($)
  await submit($)
  await clock.advance(MIN)
  const ui = await $.ui.mount({
    plugin: 'ak-pause',
    component: 'AbovePrompt',
    surface: 'terminal',
    props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 3, bodyColumns: 80, scroll: { offset: 0, bodyRows: 3 }, view: {} },
  })
  expect(await ui.find({ type: 'Text', text: '23 min am Stück' })).toBeDefined()
  await ui.unmount()
})

test('prompts nobody typed are not activity', OWNED, async ($, on) => {
  const { clock, toasts, writes } = engine(on)
  await start($)
  await submit($)
  await clock.advance(9 * MIN)
  await submit($, 'task-notification')
  await clock.advance(MIN)
  await submit($, 'scheduled-trigger')
  expect(writes.length).toBe(1)
  expect(last(toasts)).toBe('Pause')
  // The desktop app's own prompts are the person's.
  await submit($, 'sdk')
  expect(writes.length).toBe(2)
  expect(last(toasts)).toBe('0 min am Stück')
})

test('no hint while the person types', OWNED, async ($, on) => {
  const { clock, toasts } = engine(on, { block: running(61) })
  await start($)
  await type($)
  await turn($)
  await clock.settle()
  expect(plain(toasts)).toEqual([])
  await clock.advance(6_000)
  await turn($)
  await clock.settle()
  expect(plain(toasts)).toEqual(['1 h 01 am Stück. Guter Moment für eine Pause.'])
})

test('work in another app continues the block', OWNED, async ($, on) => {
  const { clock, toasts, system } = engine(on)
  system.lastInput = T
  await start($)
  await submit($)
  await clock.advance(5 * MIN)
  // The editor, not Claude: only the system sees it.
  system.lastInput = clock.now()
  await clock.advance(9 * MIN)
  expect(last(toasts)).toBe('14 min am Stück')
  await clock.advance(MIN)
  expect(last(toasts)).toBe('Pause')
})

test('a break away from the machine ends the block', OWNED, async ($, on) => {
  const { clock, toasts, stored, system } = engine(on)
  system.lastInput = T
  await start($)
  await submit($)
  await clock.advance(15 * MIN)
  expect(last(toasts)).toBe('Pause')
  system.lastInput = clock.now()
  await clock.advance(MIN)
  expect(last(toasts)).toBe('1 min am Stück')
  expect((stored.block as Block).day).toMatchObject({ breaks: 1, lastBreak: { at: T, ms: 15 * MIN } })
})

test("a sleeping Mac's dark wakes are no input, and the break is counted once", OWNED, async ($, on) => {
  const { clock, toasts, stored, system } = engine(on)
  system.lastInput = T
  await start($)
  await submit($)
  await clock.advance(2 * MIN)
  // The lid closes: 40 minutes of sleep, the ticks running only in its dark wakes.
  system.sleep = { from: T + 2 * MIN, to: T + 42 * MIN }
  await clock.advance(40 * MIN)
  expect(last(toasts)).toBe('Pause')
  expect((stored.block as Block).lastActive).toBe(T)
  // The lid opens, a key is pressed.
  system.lastInput = clock.now()
  await clock.advance(MIN)
  expect(last(toasts)).toBe('1 min am Stück')
  expect((stored.block as Block).day).toMatchObject({ breaks: 1, lastBreak: { at: T, ms: 42 * MIN } })
})

test('no block starts from an input a break back', OWNED, async ($, on) => {
  const { clock, toasts, writes, system } = engine(on)
  system.lastInput = T - 30 * MIN
  await start($)
  await clock.advance(MIN)
  expect(writes).toEqual([])
  expect(segments(toasts).filter(one => one !== undefined)).toEqual([])
})

test('without ioreg the input in Claude counts alone, asked once', OWNED, async ($, on) => {
  const { clock, toasts, system } = engine(on)
  await start($)
  await submit($)
  await clock.advance(10 * MIN)
  expect(last(toasts)).toBe('Pause')
  expect(system.asks).toBe(1)
})

test('pause-set stores a length for every session and publishes it with the segment', OWNED, async ($, on) => {
  const { clock, toasts, stored } = engine(on, { block: running(40) })
  await start($)
  await submit($)
  expect((await run($, 'pause-set', 'work 45')).text).toBe('Gesetzt: Block 45 min.')
  await clock.settle()
  expect(stored.limits).toEqual({ workMinutes: 45, breakMinutes: 10 })
  const shown = segments(toasts).at(-1)
  expect(shown?.settings?.rows.map(row => row.value)).toEqual(['45', '10'])
  // 40 minutes into a 45-minute block: the info tone from 35.
  expect(shown?.tone).toBe('info')

  await run($, 'pause-set', 'break 15')
  expect(stored.limits).toEqual({ workMinutes: 45, breakMinutes: 15 })
})

test('pause-set refuses a length it does not offer', OWNED, async ($, on) => {
  const { stored } = engine(on)
  await start($)
  expect((await run($, 'pause-set', 'work 44')).text).toMatch(/^Aufruf: \/pause-set/)
  expect((await run($, 'pause-set', 'lunch 30')).text).toMatch(/^Aufruf: /)
  expect((await run($, 'pause-set', 'work 45 break 15')).text).toMatch(/^Aufruf: /)
  expect(stored.limits).toBeUndefined()
})

test('a picker in the pane publishes the new length though it runs inside ak-mods', OWNED, async ($, on) => {
  const { clock, toasts } = engine(on, { block: running(20) })
  await start($)
  await submit($)
  await run($, 'stand-in', 'hold')
  await run($, 'pause-set', 'work 30')
  await run($, 'stand-in', 'release')
  await clock.settle()
  expect(segments(toasts).at(-1)?.settings?.rows[0]?.value).toBe('30')
})

test('the break length set decides when quiet is a break', OWNED, async ($, on) => {
  const { clock, toasts } = engine(on, { limits: { workMinutes: 60, breakMinutes: 15 } })
  await start($)
  await submit($)
  await clock.advance(12 * MIN)
  expect(last(toasts)).toBe('12 min am Stück')
  await clock.advance(3 * MIN)
  expect(last(toasts)).toBe('Pause')
})

test('a break length another session set reaches the details at the next redraw', OWNED, async ($, on) => {
  const { clock, stored } = engine(on, { block: running(20) })
  const declared = async (): Promise<string[]> => JSON.parse((await run($, 'stand-in', 'declares')).text ?? '[]')
  await start($)
  expect((await declared()).at(-1)).toMatch(/^Gezählt wird über alle Sessions\. 10 Minuten/)
  // Another session sets 15 minutes: the store is shared, this session declared 10.
  stored.limits = { workMinutes: 60, breakMinutes: 15 }
  await clock.advance(MIN)
  expect((await declared()).at(-1)).toMatch(/^Gezählt wird über alle Sessions\. 15 Minuten/)
  const count = (await declared()).length
  await clock.advance(MIN)
  // Unchanged since: no declare again.
  expect((await declared()).length).toBe(count)
})

// An ak-mods that refuses the mod but names its picked theme: the mod then draws its own band, in
// that theme's colours. The colours are none of a preset's, so only a read of the theme draws them.
const refusing: Register = on => {
  on('engine.create', async ($, e, next) => ({
    ...(await next(e)),
    mods: {
      declare: async () => false,
      isOn: async () => true,
      set: async () => {},
      setStandard: async () => {},
      move: async () => {},
      resetOrder: async () => {},
      isOrderMoved: async () => false,
      list: async () => [],
      segment: async () => {},
      theme: async () => ({
        name: 'picked',
        rings: {
          ok: { light: '#000001', dark: '#000002' },
          warn: { light: '#000003', dark: '#000004' },
          alert: { light: '#000005', dark: '#000006' },
          info: { light: '#000007', dark: '#000008' },
          dim: { light: '#000009', dark: '#00000a' },
          track: { light: '#00000b', dark: '#00000c' },
        },
        text: { warn: '#a00001', alert: '#a00002', info: '#a00003' },
        card: { border: '#a00004', fill: '#a00005' },
      }),
    },
  }))
}

const OWN_BAND = {
  plugin: 'ak-pause',
  component: 'AbovePrompt',
  surface: 'desktop',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 3, bodyColumns: 80, scroll: { offset: 0, bodyRows: 3 }, view: {} },
} as const

// A block past its hour: its time draws in the warn tone.
const lateBlock = async ($: Engine, on: On) => {
  const { clock } = engine(on, { block: running(64) })
  await start($)
  await submit($)
  await clock.advance(MIN)
  const ui = await $.ui.mount(OWN_BAND)
  // The innermost run: the line around it carries no tone.
  const time = (await ui.findAll({ type: 'Text' })).filter(one => one.text?.includes('am Stück')).at(-1)
  await ui.unmount()

  return time
}

test('the own band draws a tone on the desktop app in the theme ak-mods names', { plugins: [{ name: 'ak-mods', tier: 'user', register: refusing }] }, async ($, on) => {
  expect(await lateBlock($, on)).toMatchObject({ props: { color: '#a00001' } })
})

test('without ak-mods the own band draws a tone on the desktop app in the standard theme', async ($, on) => {
  expect(await lateBlock($, on)).toMatchObject({ props: { color: '#cd8f2d' } })
})
