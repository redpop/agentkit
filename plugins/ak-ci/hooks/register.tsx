// CI: the merge or pull request of the current branch and its checks, at a glance, and those of the
// branches this chat pushed from other worktrees of the repository; on GitHub a
// branch without a pull request shows the checks of its pushed tip. Inspired by the feature set of
// a third-party GitLab plugin (MIT); no code is taken over.
//
// GitLab is read through glab, GitHub through gh, each with its own login: the mod holds no token.
// It asks every 15 seconds while checks run, every few minutes while a change is shown (pushes also
// come from outside Claude), and on every prompt, turn end and push Claude makes.

import type { EngineInterface, Register, Timer } from 'claude-code'

import { languageFor, learnLanguage, texts } from './i18n'
import { out, record, text } from './cli'
import type { Place } from './cli'
import { draftFor, excerpt } from './joblog'
import { providerFor } from './detect'
import type { ProviderName, Status } from './model'
import { phaseOf } from './model'
import { fetchFailure, fetchStatus, openUrl } from './provider'
import { MOVES, pushDir, pushedRefs, worktreeOf, worktrees } from './track'
import type { Tracked } from '../types/index'
import type { Segment } from './view'
import { cardFor, segmentFor, toastFor } from './view'

const NAME = 'ak-ci'

// The desktop text colours of ak-mods' `standard` theme: what the mod's own band draws a tone with
// when ak-mods cannot name the picked theme's (it is not loaded, or older than 1.78.0).
const STANDARD_TONES = { warn: '#cd8f2d', alert: '#db4c46', info: '#4889cd' } as const

// The desktop text colours of the theme picked in ak-mods, else standard's (fail-open). The call
// reads ak-mods' theme, so a drawing that makes it redraws when the theme changes.
async function desktopTones($: EngineInterface): Promise<{ warn: string; alert: string; info: string }> {
  try {
    return (await $.mods.theme!()).text
  } catch {
    return STANDARD_TONES
  }
}
const FAST_MS = 15_000
const SLOW_MS = 150_000
const TICK_MS = 5_000
// The host attaches a push's checks to the change a few seconds later: look again then.
const AFTER_PUSH_MS = 10_000
// Fetches closer than this to the last one are dropped: a prompt, its turn and a push come together.
const QUIET_MS = 3_000
// The most places a chat keeps: each is asked on every fetch, so the host calls stay bounded.
const MAX_TRACKED = 5
const TRACKED = { plugin: 'ak-ci', key: 'tracked' } as const

// Publishes while ak-mods switches the mod and it is on; whether it is off. Both fail open.
type Publish = (isOn: () => Promise<boolean>, send: () => Promise<void>) => Promise<void>
type Gate = { publish: Publish; isOff: (isOn: () => Promise<boolean>) => Promise<boolean> }

/** What the mod watches, for one load of the module. */
type Watch = {
  // What the last fetch that answered found; a failed fetch leaves it, so the band does not flicker.
  status: Status
  // The segment as last drawn, for the own band too.
  shown: Segment | undefined
  // Each pipeline's estimate by its key, fetched once.
  estimates: Map<string, number | undefined>
  // The host each remote's host name is on, found once; the one the last fetch asked, for the texts.
  hosts: Map<string, ProviderName>
  provider: ProviderName | undefined
  // The toasts given, by the state the checks reached; the checks seen, by key, so ones already
  // settled at first sight get none.
  toasted: Set<string>
  seen: Set<string>
  isAuthToasted: boolean
  // When the session started: checks created later get their toast even when first seen settled.
  since: number
  inflight: Promise<void> | undefined
  lastEnded: number
  poll: Timer | undefined
  tick: Timer | undefined
  // The worktrees this chat pushed from, newest last; what each one's last answered fetch found,
  // by its directory; the session directory's own; the changes beside the one shown, newest first.
  tracked: Tracked[]
  places: Map<string, Status>
  // The host each tracked worktree's remote is on, found once: a worktree may track another remote.
  placeHosts: Map<string, ProviderName>
  // Whether a /resume put another chat in place: its places are read at the next turn.
  isResumed: boolean
  // Counts the chats this load has seen: work begun in one chat writes nothing into the next.
  chat: number
  own: Status
  others: Status[]
}

const watching = (): Watch => ({
  status: { kind: 'none' },
  shown: undefined,
  estimates: new Map(),
  hosts: new Map(),
  provider: undefined,
  toasted: new Set(),
  seen: new Set(),
  isAuthToasted: false,
  since: Number.POSITIVE_INFINITY,
  inflight: undefined,
  lastEnded: Number.NEGATIVE_INFINITY,
  poll: undefined,
  tick: undefined,
  tracked: [],
  places: new Map(),
  placeHosts: new Map(),
  isResumed: false,
  chat: 0,
  own: { kind: 'none' },
  others: [],
})

const stop = (watch: Watch) => {
  watch.poll?.cancel()
  watch.tick?.cancel()
  watch.poll = undefined
  watch.tick = undefined
}

// Function declarations, not arrows: the hooks loader follows `$` only into those.

/** Draws the status again: the segment with its card, in the band and in the own band. */
async function show($: EngineInterface, watch: Watch, gate: Gate): Promise<void> {
  const now = await $.clock.now()
  const lang = await languageFor($)
  const { status } = watch
  const segment = segmentFor(status, now, lang, watch.others.length)
  watch.shown = segment === undefined ? segment : { ...segment, card: cardFor(status, now, lang, watch.others) }
  await gate.publish(() => $.mods.isOn({ name: NAME }), () => $.mods.segment(watch.shown))
  $.ui.invalidate('ui.render')
}

/**
 * The next fetch, by what the status shows: soon while the checks run, with the time moving in
 * between; later while a change (a merge or pull request, a branch tip) is shown; none without one.
 */
function arm($: EngineInterface, watch: Watch, gate: Gate): void {
  stop(watch)
  const changes = [watch.status, ...watch.others].filter(one => one.kind === 'change')
  if (changes.length === 0) return
  const isRunning = changes.some(one => phaseOf(one.change.checks) === 'running')
  watch.poll = $.clock.after(isRunning ? FAST_MS : SLOW_MS, () => {
    refresh($, watch, gate).catch(() => {})
  })
  if (isRunning) {
    watch.tick = $.clock.every(TICK_MS, () => {
      show($, watch, gate).catch(() => {})
    })
  }
}

/**
 * A toast for each state the checks reach while the mod watches them. Checks that were there
 * before the session started get none for the state they had at first sight. GitHub checks seen
 * running again (a re-run) may reach a state they had before: its toast comes again.
 */
async function announce($: EngineInterface, watch: Watch, status: Status): Promise<void> {
  if (status.kind !== 'change' || status.change.checks === undefined) return
  const { key, createdAt } = status.change.checks
  // Two changes can share their checks (one commit, two pull requests): each gets its own toasts.
  const of = `${status.provider} ${status.change.repo} ${status.change.ref}|`
  // GitHub only: a GitLab pipeline held at a manual job that runs and stops at the same job again
  // is the same wait, not news.
  if (status.provider === 'github' && phaseOf(status.change.checks) === 'running') {
    for (const given of watch.toasted) if (given.startsWith(`${of}${key}:`)) watch.toasted.delete(given)
  }
  const toast = toastFor(status, await languageFor($))
  const isOld = !watch.seen.has(of + key) && Date.parse(createdAt) < watch.since
  watch.seen.add(of + key)
  if (toast === undefined || watch.toasted.has(of + toast.key)) return
  watch.toasted.add(of + toast.key)
  if (!isOld) $.ui.toast(toast.text)
}

/**
 * Whether a place's change has ended: it had a merge or pull request and now has none (merged,
 * closed), or on GitHub only the branch tip is left. A place that never had one is still waiting
 * for it: a push comes before its merge request.
 */
function hasEnded(last: Status | undefined, next: Status): boolean {
  if (last?.kind !== 'change' || last.change.number === undefined) return false

  return next.kind === 'none' || (next.kind === 'change' && next.change.number === undefined)
}

/**
 * Fetches the change of each tracked place in its own directory, through the host its own remote
 * is on. A place whose worktree is gone, or whose change has ended, is dropped; a fetch that
 * failed keeps the place's last status. Asked one after another, so the host sees no burst.
 */
async function follow($: EngineInterface, watch: Watch): Promise<void> {
  if (watch.tracked.length === 0) return
  const chat = watch.chat
  const porcelain = await out($, ['git', 'worktree', 'list', '--porcelain'])
  // Without an answer nothing is known to be gone: every place stays.
  const there = porcelain === undefined ? undefined : new Set(worktrees(porcelain).map(one => one.path))
  // The entries this fetch looked at, not their directories: a push may replace one while it runs.
  const gone = new Set<Tracked>()
  const places = new Map<string, Status>()
  for (const one of watch.tracked) {
    if (there !== undefined && !there.has(one.cwd)) {
      gone.add(one)
      continue
    }
    const place = { cwd: one.cwd }
    const known = watch.placeHosts.get(one.cwd)
    const host = known ?? (await providerFor($, watch.hosts, place))
    if (known === undefined && host !== undefined) watch.placeHosts.set(one.cwd, host)
    const next = await statusAt($, watch, host, place)
    const last = watch.places.get(one.cwd)
    if (hasEnded(last, next)) {
      gone.add(one)
      continue
    }
    if (next.kind !== 'none' && !isFailure(next)) places.set(one.cwd, next)
    else if (last !== undefined && isFailure(next)) places.set(one.cwd, last)
  }
  // A /clear or resume while it ran: what it found belongs to the chat that ended.
  if (chat !== watch.chat) return
  watch.places = places
  if (gone.size > 0) {
    watch.tracked = watch.tracked.filter(one => !gone.has(one))
    for (const one of gone) if (!watch.tracked.some(kept => kept.cwd === one.cwd)) watch.placeHosts.delete(one.cwd)
    await keep($, watch)
  }
}

/**
 * The change the band shows and those beside it: the session directory's own first, else the
 * tracked one pushed last. Only changes count as others: a place that cannot be read is not news.
 */
function choose(watch: Watch): void {
  const tracked = [...watch.tracked]
    .reverse()
    .map(one => watch.places.get(one.cwd))
    .filter((one): one is Status => one !== undefined && one.kind === 'change')
  const changes = watch.own.kind === 'change' ? [watch.own, ...tracked] : tracked
  watch.status = changes[0] ?? watch.own
  watch.others = changes.slice(1)
}

/** A fetch that did not answer: the last status it would replace stands. */
const isFailure = (status: Status) => status.kind === 'unavailable' && status.reason === 'error'

/** The status of the change at `place`, from the host `provider` names; none without a host. */
async function statusAt($: EngineInterface, watch: Watch, provider: ProviderName | undefined, place: Place = {}): Promise<Status> {
  return provider === undefined ? { kind: 'none' } : fetchStatus($, provider, watch.estimates, place)
}

/** Fetches the status and draws it; at most one fetch at a time, none right after another. */
async function refresh($: EngineInterface, watch: Watch, gate: Gate): Promise<void> {
  if (watch.inflight !== undefined) return watch.inflight
  // Claimed before the first wait, so a trigger in the same moment joins this fetch.
  watch.inflight = (async () => {
    if ((await $.clock.now()) - watch.lastEnded < QUIET_MS) return
    if (await gate.isOff(() => $.mods.isOn({ name: NAME }))) {
      stop(watch)
      return
    }
    const provider = await providerFor($, watch.hosts)
    watch.provider = provider
    // The own change and the tracked places together: the band does not wait on the places.
    const hadTracked = watch.tracked.length > 0
    const [next] = await Promise.all([statusAt($, watch, provider), follow($, watch)])
    watch.lastEnded = await $.clock.now()
    const isFailed = isFailure(next)
    // Nothing was tracked, so nothing else can have changed: the last segment stands.
    if (isFailed && !hadTracked) {
      arm($, watch, gate)
      return
    }
    if (provider !== undefined && next.kind === 'unavailable' && next.reason === 'no-auth' && !watch.isAuthToasted) {
      watch.isAuthToasted = true
      $.ui.toast(texts(await languageFor($)).noAuth(next.provider ?? provider))
    }
    if (!isFailed) watch.own = next
    choose(watch)
    for (const status of [watch.status, ...watch.others]) await announce($, watch, status)
    await show($, watch, gate)
    arm($, watch, gate)
  })().finally(() => {
    watch.inflight = undefined
  })

  return watch.inflight
}

/** Keeps the tracked places with the chat, so a /resume brings them back and a /clear does not. */
async function keep($: EngineInterface, watch: Watch): Promise<void> {
  await $.state.set(TRACKED, watch.tracked, { lasts: 'transcript' })
}

/**
 * Remembers the worktrees a push named, from the Bash call's output. A branch checked out in no
 * worktree, or in the session's own directory, is the current branch's business, not a place.
 */
async function learn($: EngineInterface, watch: Watch, command: string, result: unknown): Promise<void> {
  const chat = watch.chat
  const answer = record(result)
  const refs = pushedRefs([text(answer?.stdout) ?? '', text(answer?.stderr) ?? ''].join('\n'))
  if (refs.length === 0) return
  const porcelain = await out($, ['git', 'worktree', 'list', '--porcelain'])
  if (porcelain === undefined) return
  // The checkout's root, as git worktree list names it: the session may sit in a subdirectory.
  const own = (await out($, ['git', 'rev-parse', '--show-toplevel'])) ?? (await $.session.cwd().catch(() => ''))
  // A pushed HEAD is the branch checked out where the push ran, whatever the remote calls it.
  const dir = pushDir(command)
  const head = refs.some(one => one.from === 'HEAD')
    ? await out($, ['git', 'rev-parse', '--abbrev-ref', 'HEAD'], dir === undefined ? {} : { cwd: dir })
    : undefined
  const branches = refs.map(one => (one.from === 'HEAD' ? (head !== undefined && head !== 'HEAD' ? head : one.to) : one.from))
  const now = await $.clock.now()
  // A /clear or resume while it ran: the push belongs to the chat that ended.
  if (chat !== watch.chat) return
  let isChanged = false
  for (const branch of new Set(branches)) {
    const cwd = worktreeOf(porcelain, branch)
    if (cwd === undefined || cwd === own) continue
    watch.tracked = [...watch.tracked.filter(one => one.cwd !== cwd), { cwd, branch, touched: now }].slice(-MAX_TRACKED)
    // Its branch may track another remote than before: its host is looked up afresh.
    watch.placeHosts.delete(cwd)
    isChanged = true
  }
  if (isChanged) await keep($, watch)
}

/** A fetch off the hook that asked: it runs glab or gh, which the prompt or the turn should not wait for. */
function soon($: EngineInterface, watch: Watch, gate: Gate, ms = 0): void {
  $.clock.after(ms, () => {
    refresh($, watch, gate).catch(() => {})
  })
}

export const register: Register = on => {
  // Whether ak-mods switches this mod: false once its declare was refused or
  // threw (no ak-mods loaded, or it failed). Then the mod runs on.
  let isSwitched = true
  // Counts this mod's switch changes: a republish scheduled for one change is dropped once another
  // followed it.
  let switches = 0
  const watch = watching()

  // Off only when ak-mods switches the mod and says so. A call that throws
  // leaves the mod on (fail-open).
  const isOff = async (isOn: () => Promise<boolean>): Promise<boolean> => {
    if (!isSwitched) return false
    try {
      return !(await isOn())
    } catch {
      return false
    }
  }

  // Publishes while ak-mods switches the mod and it is on. A publish that throws hands the drawing
  // back to the mod's own band (fail-open).
  const publish = async (isOn: () => Promise<boolean>, send: () => Promise<void>) => {
    if (!isSwitched || (await isOff(isOn))) return
    try {
      await send()
    } catch {
      isSwitched = false
    }
  }
  const gate: Gate = { publish, isOff }

  on('session.start', async ($, e, next) => {
    const t = texts(await learnLanguage($))
    watch.since = await $.clock.now()
    // A /resume brings the chat's places back; a new chat or a /clear has none.
    watch.tracked = (await $.state.get(TRACKED).catch(() => undefined))?.value ?? []
    try {
      isSwitched = await $.mods.declare({ name: NAME, title: t.title, summary: t.summary, details: t.details })
    } catch {
      isSwitched = false
    }
    await $.command.register({ name: 'ci-open', description: 'Open the merge or pull request the band shows, or its checks', immediate: true })
    await $.command.register({ name: 'ci-link', description: 'Copy the link ci-open opens', immediate: true })
    await $.command.register({ name: 'ci-errors', description: "Put the failed job's log excerpt in the prompt box", immediate: true })
    soon($, watch, gate)

    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    const done = await next(e)
    soon($, watch, gate)

    return done
  }).catch(($, e, next) => next(e))

  // A subagent's turn changes nothing on the host the main loop has not.
  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    if (!e.agentId) soon($, watch, gate)

    return done
  }).catch(($, e, next) => next(e))

  // A checkout, switch or push, or a new merge or pull request: look at once, and again once the
  // host has attached the new checks.
  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const done = await next(e)
    if (MOVES.test(e.command) && !(await isOff(() => $.mods.isOn({ name: NAME })))) {
      // A subagent's push counts too: worktree agents push their own branches. Learned off the
      // hook, before the fetch it starts, so the Bash call returns at once.
      const { result } = done
      $.clock.after(0, () => {
        learn($, watch, e.command, result)
          .catch(() => {})
          .finally(() => refresh($, watch, gate).catch(() => {}))
      })
      soon($, watch, gate, AFTER_PUSH_MS)
    }

    return done
  }).catch(($, e, next) => next(e))

  // /clear, /resume and /branch end the chat, and ak-mods clears every segment with it. Publish
  // again once the end has passed.
  // No session.start follows: a /clear leaves the new chat without places, a resume reads the
  // resumed chat's at its first turn.
  on('session.end', async ($, e, next) => {
    if (e.reason === 'clear' || e.reason === 'resume') {
      watch.chat += 1
      watch.tracked = []
      watch.places = new Map()
      watch.placeHosts = new Map()
      watch.isResumed = e.reason === 'resume'
      choose(watch)
    }
    $.clock.after(0, () => {
      ;(e.reason === 'clear' ? keep($, watch) : Promise.resolve())
        .catch(() => {})
        .finally(() => show($, watch, gate).catch(() => {}))
    })

    return next(e)
  }).catch(($, e, next) => next(e))

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined && watch.isResumed) {
      watch.isResumed = false
      watch.tracked = (await $.state.get(TRACKED).catch(() => undefined))?.value ?? []
    }

    return next(e)
  }).catch(($, e, next) => next(e))

  on('command.run', { command: 'ci-open' }, async $ => {
    const { status } = watch
    // A change whose address is not known (the repository lookup failed) has nothing to open.
    if (status.kind === 'change' && status.change.webUrl !== '') await openUrl($, status.change.webUrl)
    else $.ui.toast(texts(await languageFor($)).noChange(watch.provider))

    return {}
  })

  // The address ci-open opens, copied. Should no clipboard take it, the toast names it and why, so
  // it can be copied by hand.
  on('command.run', { command: 'ci-link' }, async $ => {
    const t = texts(await languageFor($))
    const { status } = watch
    if (status.kind !== 'change' || status.change.webUrl === '') {
      $.ui.toast(t.noChange(watch.provider))
      return {}
    }
    const url = status.change.webUrl
    const copied = await $.ui.copy({ text: url })
    $.ui.toast(copied.isCopied ? t.copied : t.notCopied(url, copied.reason))

    return {}
  })

  // The failed job's log as a draft after what is typed: a sentence can be added before it goes.
  on('command.run', { command: 'ci-errors' }, async $ => {
    const lang = await languageFor($)
    const t = texts(lang)
    const { status } = watch
    const failure =
      status.kind === 'change' && status.change.checks !== undefined ? await fetchFailure($, status.provider, status.change.checks) : undefined
    if (status.kind !== 'change' || failure === undefined) {
      $.ui.toast(t.noLog)
      return {}
    }
    // A check without a log of its own (a commit status) is named; the prompt box stays as it is.
    if ('noLog' in failure) {
      $.ui.toast(t.noLogFor(failure.job.name))
      return {}
    }
    const body = draftFor(status.provider, status.change, failure.job, excerpt(failure.trace), lang, failure.isCut)
    const box = await $.prompt.read()
    const filled = await $.prompt.fill({ text: box.text === '' ? body : `\n\n${body}`, mode: 'append' })
    if (!filled.isFilled) $.ui.toast(t.noBox)

    return {}
  })

  // The mod's own band, drawn only while ak-mods does not switch the mod:
  // otherwise ak-mods draws its segment, never both.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (isSwitched) return next(e)
    const below = await next(e)
    const { shown } = watch
    if (e.props?.hasSurvey || shown === undefined) return below

    const { Box, Text } = $.ui.resolve(e)
    // As ak-mods draws a tone in the shared band: `ok` in the text colour, so only what needs
    // attention stands out. The desktop app paints no theme key on text: there a tone takes the
    // colour of the theme picked in ak-mods.
    const isDesktop = e.surface === 'desktop'
    const desktop = isDesktop ? await desktopTones($) : STANDARD_TONES
    const TONES: Record<string, { color?: string; bold?: true; dimColor?: true }> = {
      warn: { color: isDesktop ? desktop.warn : 'warning' },
      alert: { color: isDesktop ? desktop.alert : 'error', bold: true },
      info: { color: isDesktop ? desktop.info : 'suggestion' },
      dim: { dimColor: true },
    }
    const mine = (
      <Box flexDirection="row">
        <Text>
          {(shown.parts ?? [shown]).map((part, at) => (
            <Text key={`part-${at}`} {...TONES[part.tone ?? '']}>
              {part.text}
            </Text>
          ))}
        </Text>
      </Box>
    )

    return <Box flexDirection="column">{below ? [mine, below] : [mine]}</Box>
  })

  // This mod's switch changed, and the write landed: when on, fetch and publish again (ak-mods
  // cleared the segment at the switch-off); when off, stop asking the host. Not from inside this
  // hook: it runs within the `set` of ak-mods, where a segment call resolves without reaching it.
  on('state.set', { plugin: 'ak-mods', key: 'on' }, async ($, e, next) => {
    const done = await next(e)
    const isOn = e.value[NAME] === true
    if (isSwitched && done.value?.isSet === true && isOn !== (e.previous?.[NAME] === true)) {
      const change = ++switches
      if (isOn) {
        $.clock.after(0, () => {
          if (change !== switches) return
          watch.lastEnded = Number.NEGATIVE_INFINITY
          refresh($, watch, gate).catch(() => {})
        })
      } else {
        stop(watch)
      }
      $.ui.invalidate('ui.render')
    }

    return done
  }).catch(($, e, next) => next(e))
}
