import { update as updateState } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { languageFor, learnLanguage, texts } from './i18n'
import { endTurn, isActive, notePrompt, parseLog, parseSettings, pluginOf, recordSkill, startTurn, total } from './log'
import type { Pending, Settings, SkillLog } from './log'
import { COMMAND, segmentOf, shortName, timeOf } from './view'
import type { Segment } from './view'

const NAME = 'ak-skills'
const LOG = { plugin: 'ak-skills', key: 'log' } as const
const PANE_OPEN = { plugin: 'ak-skills', key: 'isPaneOpen' } as const
const IN_BAND = { plugin: 'ak-skills', key: 'isInBand' } as const
const SETTINGS_KEY = 'settings'
// The mark of a skill used for the current prompt: a fixed colour on the desktop app, where theme
// keys may draw grey.
const ACTIVE_COLOUR = { desktop: '#d97757', other: 'claude' } as const
// Below this many columns a skill's plugin moves under its name, a second line. Columns count
// code-font cells; the desktop app's proportional text fits more, so one line holds until the pane
// is really narrow.
const NARROW_COLUMNS = 30
// Function declarations, not arrows: past an import the hooks loader follows `$` only into those.

/** This conversation's log; empty when none is held, it has a bad shape, or it is another's. */
async function logOf($: EngineInterface): Promise<SkillLog> {
  const [{ value }, id] = await Promise.all([$.state.get(LOG), $.session.id()])

  return parseLog(value, id)
}

/**
 * Applies `change` to this conversation's log as it stands at the write, and redraws the pane when
 * the log changed. Answers whether it did.
 */
async function changeLog($: EngineInterface, change: (log: SkillLog) => SkillLog): Promise<boolean> {
  const id = await $.session.id()
  const out = { isChanged: false }
  await updateState($, LOG, value => {
    const log = parseLog(value, id)
    const next = change(log)
    out.isChanged = next !== log

    return next
  })
  if (out.isChanged) $.ui.invalidate('ui.render')

  return out.isChanged
}

/**
 * The settings: the session's copy, which a drawing subscribes to, else those kept across sessions,
 * else the defaults when the read fails.
 */
async function settingsOf($: EngineInterface): Promise<Settings> {
  const { value } = await $.state.get(IN_BAND)
  if (typeof value === 'boolean') return { isInBand: value }
  try {
    return parseSettings(await $.store.get(SETTINGS_KEY))
  } catch {
    return parseSettings(undefined)
  }
}

/** The segment for the held log. */
async function segmentNow($: EngineInterface): Promise<Segment> {
  return segmentOf(await logOf($), await languageFor($), await settingsOf($))
}

/** Opens the pane, to the front. */
async function openPane($: EngineInterface): Promise<void> {
  const { isPlaced } = await $.ui.open({ id: NAME, title: texts(await languageFor($)).title, focus: true })
  // A pane no surface placed is not open: the next /skill-log opens it rather than closing it.
  await $.state.set(PANE_OPEN, isPlaced)
}

/**
 * The skill a typed slash command may run: any command but a built-in and this mod's own, as the
 * typeahead lists it. Whether it was a skill shows when a turn starts on it.
 */
async function pendingOf($: EngineInterface, name: string): Promise<Pending | undefined> {
  if (name === COMMAND) return undefined
  const info = (await $.command.list().catch(() => [])).find(command => command.name === name)
  if (info === undefined || info.source === 'builtin') return undefined

  return { name, origin: info.plugin ?? pluginOf(name) ?? info.source }
}

/** Sets whether the band shows the mod: for this session, which redraws the pane, and kept for the next. */
async function setBand($: EngineInterface, isInBand: boolean): Promise<void> {
  await $.state.set(IN_BAND, isInBand)
  await $.store.set(SETTINGS_KEY, { isInBand })
}

/**
 * `/skill-log` alone opens or closes the pane, `show` opens it, `band on|off` sets whether the band
 * shows the mod. Answers what to tell the person, empty for nothing.
 */
async function runCommand($: EngineInterface, args: string): Promise<string> {
  const t = texts(await languageFor($))
  const words = args.trim().toLowerCase().split(/\s+/).filter(word => word !== '')
  if (words.length === 0) {
    const { value: isOpen = false } = await $.state.get(PANE_OPEN)
    if (isOpen) await $.ui.close({ id: NAME })
    else await openPane($)

    return ''
  }
  if (words.length === 1 && words[0] === 'show') {
    await openPane($)

    return ''
  }
  if (words.length === 2 && words[0] === 'band' && (words[1] === 'on' || words[1] === 'off')) {
    await setBand($, words[1] === 'on')

    return words[1] === 'on' ? t.bandIsOn : t.bandIsOff
  }

  return t.usage
}

export const register: Register = on => {
  // Whether ak-mods switches this mod: false once its declare was refused or threw (no ak-mods
  // loaded, or it failed). Then the mod runs on.
  let isSwitched = true
  // Counts this mod's switch changes, so a republish scheduled for one change is dropped once
  // another followed it.
  let switches = 0

  // Off only when ak-mods switches the mod and says so. A call that throws leaves the mod on
  // (fail-open).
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

  on('session.start', async ($, e, next) => {
    const t = texts(await learnLanguage($))
    try {
      isSwitched = await $.mods.declare({ name: NAME, title: t.title, summary: t.summary, details: t.details })
    } catch {
      isSwitched = false
    }
    await $.command.register({ name: COMMAND, description: t.command, immediate: true })
    await publish(() => $.mods.isOn({ name: NAME }), async () => $.mods.segment(await segmentNow($)))

    return next(e)
  })

  // /clear, /resume and /branch end the chat, and ak-mods clears every segment with it: publish
  // again once the end has passed. The log follows the conversation id on its own.
  on('session.end', async ($, e, next) => {
    $.clock.after(0, () => {
      publish(() => $.mods.isOn({ name: NAME }), async () => $.mods.segment(await segmentNow($)))
        .then(() => $.ui.invalidate('ui.render'))
        .catch(() => {})
    })

    return next(e)
  }).catch(($, e, next) => next(e))

  // The mod's own band, drawn only while ak-mods does not switch the mod, and only when the person
  // put the mod in the band.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (isSwitched) return next(e)
    const segment = await segmentNow($)
    if (segment.isPaneOnly === true) return next(e)
    const { Text } = $.ui.resolve(e)

    return <Text>{segment.text}</Text>
  })

  // Each turn of the main conversation moves the log on; the skills stamped with it are this
  // prompt's, a skill typed as /name among them. Not each prompt: a slash command such as
  // /skill-log enters as one and starts no turn.
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined && !(await isOff(() => $.mods.isOn({ name: NAME })))) {
      const hadPending = (await logOf($)).pending !== undefined
      const now = await $.clock.now()
      await changeLog($, log => startTurn(log, now))
      if (hadPending) await publish(() => $.mods.isOn({ name: NAME }), async () => $.mods.segment(await segmentNow($)))
    }

    return next(e)
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    // Also while off: a turn the mod saw start must not stay running once it is switched on again.
    if (e.agentId === undefined) await changeLog($, endTurn)

    return done
  }).catch(($, e, next) => next(e))

  // A skill typed as /name enters as a slash command: kept until its turn starts. Any other prompt
  // drops it, so a command that starts no turn never counts.
  on('prompt.submit', async ($, e, next) => {
    if (await isOff(() => $.mods.isOn({ name: NAME }))) return next(e)
    const pending = e.command === undefined ? undefined : await pendingOf($, e.command.name)
    await changeLog($, log => notePrompt(log, pending))
    const done = await next(e)
    if (done.drop !== undefined) await changeLog($, log => notePrompt(log, undefined))

    return done
  }).catch(($, e, next) => next(e))

  // A skill Claude runs through the Skill tool, in the main conversation or a subagent.
  on('tool.call', { tool: 'Skill' }, async ($, e, next) => {
    const done = await next(e)
    if ('deny' in done || done.isError === true) return done
    if (await isOff(() => $.mods.isOn({ name: NAME }))) return done
    const now = await $.clock.now()
    await changeLog($, log => recordSkill(log, e.skill, now, pluginOf(e.skill)))
    await publish(() => $.mods.isOn({ name: NAME }), async () => $.mods.segment(await segmentNow($)))

    return done
  }).catch(($, e, next) => next(e))

  on('command.run', { command: COMMAND }, async ($, e) => {
    if (await isOff(() => $.mods.isOn({ name: NAME }))) await $.mods.set({ name: NAME, on: true })
    const text = await runCommand($, e.args)
    // Off the hook: a pick in the Mods card runs this inside ak-mods' own call, where a segment call
    // resolves without reaching ak-mods.
    $.clock.after(0, () => {
      publish(() => $.mods.isOn({ name: NAME }), async () => $.mods.segment(await segmentNow($))).catch(() => {})
    })

    return text === '' ? {} : { text }
  })

  on('ui.close', async ($, e, next) => {
    if (e.id === NAME) await $.state.set(PANE_OPEN, false)

    return next(e)
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Pane', requestId: NAME }, async ($, e, next) => {
    if (await isOff(() => $.mods.isOn({ name: NAME }))) return next(e)
    const { Box, Text, Button } = $.ui.resolve(e)
    const t = texts(await languageFor($))
    const log = await logOf($)
    const settings = await settingsOf($)
    const isTerminal = e.surface === 'terminal'
    const mark = e.surface === 'desktop' ? ACTIVE_COLOUR.desktop : ACTIVE_COLOUR.other
    // Narrow, a row puts the plugin under the name; it is always shown.
    const isNarrow = e.props.bodyColumns < NARROW_COLUMNS
    const isAnyNow = log.skills.some(row => isActive(log, row))
    const toggleBand = () => {
      void setBand($, !settings.isInBand).then(() => {
        $.clock.after(0, () => {
          publish(() => $.mods.isOn({ name: NAME }), async () => $.mods.segment(await segmentNow($))).catch(() => {})
        })
      })
    }
    // A section's head: its name and a short count, small and dim beside it.
    const head = (title: string, count: string) => (
      <Box flexDirection="row" alignItems="center" columnGap={1} marginBottom="xs">
        <Text bold>{title}</Text>
        <Text size="caption" dimColor>
          {count}
        </Text>
      </Box>
    )

    return (
      <Box flexDirection="column">
        <Box flexDirection="column" marginBottom={2}>
          {head(t.used, `${log.skills.length} ${t.skillsWord(log.skills.length)} · ${t.uses(total(log))}`)}
          {log.skills.length === 0 && (
            <Text size="caption" dimColor>
              {t.none}
            </Text>
          )}
          {log.skills.map(row => {
            const isNow = isActive(log, row)

            return (
              // One line a skill: its name without the plugin, the plugin dim after it (under it
              // where the pane is narrow), then the figures at the right edge. The figures never
              // shrink, and the mark beside the name is a dot that the legend under the list explains.
              <Box key={`skill-${row.name}`} flexDirection="row" alignItems="center" columnGap={1} marginBottom={isTerminal ? 0 : 'xs'}>
                <Box flexDirection={isNarrow ? 'column' : 'row'} alignItems={isNarrow ? 'flex-start' : 'center'} columnGap={1} flexGrow={1} flexShrink={1}>
                  <Box flexDirection="row" alignItems="center" columnGap={1}>
                    <Text bold={isNow}>{shortName(row.name)}</Text>
                    {isNow && <Text color={mark}>●</Text>}
                  </Box>
                  {row.origin !== undefined && (
                    // One line at most: a plugin too long for the room is cut, never wrapped.
                    <Box flexShrink={1}>
                      <Text size="caption" dimColor maxLines={1}>
                        {row.origin}
                      </Text>
                    </Box>
                  )}
                </Box>
                <Box flexDirection="row" alignItems="center" columnGap={1} flexShrink={0}>
                  <Text tabular>{`×${row.count}`}</Text>
                  <Text size="caption" dimColor tabular>
                    {timeOf(row.last)}
                  </Text>
                </Box>
              </Box>
            )
          })}
          {isAnyNow && (
            <Box marginTop="xs">
              <Text size="caption" dimColor>
                <Text color={mark}>●</Text>
                {` ${t.active}`}
              </Text>
            </Box>
          )}
        </Box>
        {/* The setting as the Mods pane lays one out: its name dim on the left, its value to press
            on the right. */}
        <Box flexDirection="row" alignItems="center" columnGap={1}>
          <Text size="caption" dimColor>
            {t.bandSetting}
          </Text>
          <Box flexGrow={1} />
          <Button key="band" label={settings.isInBand ? t.on : t.off} plain onPress={toggleBand} />
        </Box>
      </Box>
    )
  })

  // This mod's switch changed, and the write landed: when on, publish its segment again (ak-mods
  // cleared it at the switch-off); when off, close its pane. The publish runs off this hook: from
  // inside it, within ak-mods's `set`, a segment call resolves without reaching ak-mods.
  on('state.set', { plugin: 'ak-mods', key: 'on' }, async ($, e, next) => {
    const done = await next(e)
    const isOn = e.value[NAME] === true
    if (isSwitched && done.value?.isSet === true && isOn !== (e.previous?.[NAME] === true)) {
      const change = ++switches
      if (isOn) {
        $.clock.after(0, () => {
          if (change !== switches) return
          publish(async () => true, async () => $.mods.segment(await segmentNow($))).then(() => $.ui.invalidate('ui.render'))
        })
      }
      if (!isOn) await $.ui.close({ id: NAME })
    }

    return done
  }).catch(($, e, next) => next(e))
}
