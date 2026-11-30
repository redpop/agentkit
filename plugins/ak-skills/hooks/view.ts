import type { EngineInterface } from 'claude-code'

import type { Lang } from './i18n'
import { texts } from './i18n'
import { total } from './log'
import type { Settings, SkillLog } from './log'

export type Segment = NonNullable<Parameters<EngineInterface['mods']['segment']>[0]>

type Part = NonNullable<Segment['parts']>[number]

export const COMMAND = 'skill-log'
// The segment's mark where no icon is drawn: a plain glyph, never the emoji ⚡.
const GLYPH = '↯'

/**
 * The mod's part of the shared band. The band shows it only when the person turned that on: then
 * the uses in all, a figure with its dim label as the other mods' segments read, then the skill used
 * last without its plugin (`↯ 7 uses · tdd`, on the desktop app behind ak-mods' line icon `zap`),
 * short of room the icon and the figure. Otherwise the segment is the Mods pane's
 * alone, summing up the log, with the way to the pane and the setting that puts it in the band.
 */
export const segmentOf = (log: SkillLog, lang: Lang, settings: Settings): Segment => {
  const t = texts(lang)
  const uses = total(log)
  const button = { label: t.show, command: COMMAND, args: 'show', isOnText: true }
  const settingRows = {
    command: COMMAND,
    rows: [
      {
        key: 'band',
        label: t.bandSetting,
        value: settings.isInBand ? 'on' : 'off',
        options: [
          { value: 'on', label: t.on },
          { value: 'off', label: t.off },
        ],
      },
    ],
  }
  const last = log.skills[0]
  if (last === undefined) return { text: t.emptySegment, tone: 'dim', isPaneOnly: !settings.isInBand, button, settings: settingRows }
  const summary = `${log.skills.length} ${t.skillsWord(log.skills.length)} · ${t.uses(uses)}`
  if (!settings.isInBand) return { text: summary, tone: 'dim', isPaneOnly: true, button, settings: settingRows }
  // The terminal draws a plain glyph; the desktop app draws ak-mods' line icon in its place, as the
  // other mods' icons, never an emoji. The glyph is what a reader that cannot see the icon gets.
  const name = shortName(last.name)
  const tail: Part[] = [{ text: ` ${t.usesWord(uses)}`, tone: 'dim' }, { text: ' · ', tone: 'dim' }, { text: name }]
  const parts: Part[] = [{ text: `${GLYPH} ` }, { text: String(uses) }, ...tail]
  const rich: Part[] = [{ text: GLYPH, icon: 'zap' }, { text: ` ${uses}` }, ...tail]
  const short: Part[] = [{ text: GLYPH }, { text: String(uses) }]
  const shortRich: Part[] = [{ text: GLYPH, icon: 'zap' }, { text: ` ${uses}` }]
  const join = (runs: Part[]) => runs.map(run => run.text).join('')

  return {
    text: join(parts),
    parts,
    rich,
    compact: { text: join(short), parts: short, rich: shortRich },
    // The Mods pane shows the detail under the text: what the text does not say yet.
    detail: `${log.skills.length} ${t.skillsWord(log.skills.length)} · ${t.lastAt(timeOf(last.last))}`,
    tone: 'ok',
    priority: 2,
    button,
    settings: settingRows,
  }
}

/** A skill's name without the plugin before it (`plugin:skill` reads `skill`), as the band shows it. */
export const shortName = (name: string): string => name.slice(name.indexOf(':') + 1) || name

/** A moment as the pane shows it: hours and minutes, local time. */
export const timeOf = (ms: number): string => {
  const at = new Date(ms)

  return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`
}
