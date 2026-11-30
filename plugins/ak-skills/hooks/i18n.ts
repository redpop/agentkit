import type { EngineInterface } from 'claude-code'

/** The languages the texts come in. */
export type Lang = 'en' | 'de'

// Claude Code's `language` setting names a language in words (`German`, `Deutsch`) or by its code
// (`de`); LC_ALL, LC_MESSAGES and LANG carry a locale (`de_DE.UTF-8`).
const GERMAN = /^(de$|de[_-]|german|deutsch)/i

/** German when the first of `values` that is set names it, else English. */
export const languageOf = (values: readonly unknown[]): Lang => {
  const first = values.find((value): value is string => typeof value === 'string' && value.trim() !== '')

  return first !== undefined && GERMAN.test(first.trim()) ? 'de' : 'en'
}

/**
 * The language of this session's texts: Claude Code's `language` setting, else LC_ALL, LC_MESSAGES
 * or LANG, else English. Not the system's: on macOS the runtime reports en-US whatever the system
 * is set to. A read that fails counts as unset.
 */
async function detect($: EngineInterface): Promise<Lang> {
  const setting = await $.config.list().then(
    rows => rows.find(row => row.key === 'language')?.value,
    () => undefined,
  )
  // Each name written out: the hooks loader lists the variables a module reads.
  const locales = await Promise.all([
    $.env.get('LC_ALL').catch(() => undefined),
    $.env.get('LC_MESSAGES').catch(() => undefined),
    $.env.get('LANG').catch(() => undefined),
  ])

  return languageOf([setting, ...locales])
}

// The language read for this load of the module; read again at each session start.
let language: Promise<Lang> | undefined

// Function declarations, not arrows: past an import the hooks loader follows `$` only into those.

/** Reads the language afresh, at a session start. */
export function learnLanguage($: EngineInterface): Promise<Lang> {
  language = detect($)

  return language
}

/** The language as last read, read now when this load of the module has not yet. */
export function languageFor($: EngineInterface): Promise<Lang> {
  return language ?? learnLanguage($)
}

const EN = {
  title: 'Skills',
  summary: 'Which skills this session used and how often, live in a pane.',
  details:
    'Counts every skill typed as /name and every skill Claude runs through the Skill tool, and marks ' +
    'those of the current prompt. /skill-log opens or closes the pane; the band shows the mod only ' +
    'when you turn that on.',
  command: 'Skills used in this session: /skill-log opens or closes the pane; /skill-log band on|off',
  used: 'Used',
  none: 'No skill used yet in this session.',
  active: 'this prompt',
  uses: (n: number): string => (n === 1 ? '1 use' : `${n} uses`),
  usesWord: (n: number): string => (n === 1 ? 'use' : 'uses'),
  lastAt: (time: string): string => `last ${time}`,
  skillsWord: (n: number): string => (n === 1 ? 'skill' : 'skills'),
  emptySegment: 'No skills yet',
  bandSetting: 'In the band',
  on: 'on',
  off: 'off',
  show: 'Skills',
  bandIsOn: 'Skills show in the band.',
  bandIsOff: 'Skills show in the pane only.',
  usage: 'Usage: /skill-log, /skill-log show, /skill-log band on|off',
}

const DE: typeof EN = {
  title: 'Skills',
  summary: 'Welche Skills diese Session wie oft verwendet hat, live in einem Pane.',
  details:
    'Zählt jeden als /name eingetippten Skill und jeden, den Claude über das Skill-Tool aufruft, und ' +
    'markiert die des aktuellen Prompts. /skill-log öffnet oder schließt das Pane; im Band erscheint ' +
    'der Mod nur, wenn du das einschaltest.',
  command: 'Skills dieser Session: /skill-log öffnet oder schließt das Pane; /skill-log band on|off',
  used: 'Verwendet',
  none: 'In dieser Session wurde noch kein Skill verwendet.',
  active: 'dieser Prompt',
  uses: (n: number) => (n === 1 ? '1 Aufruf' : `${n} Aufrufe`),
  usesWord: (n: number) => (n === 1 ? 'Aufruf' : 'Aufrufe'),
  lastAt: (time: string) => `zuletzt ${time}`,
  skillsWord: (n: number) => (n === 1 ? 'Skill' : 'Skills'),
  emptySegment: 'Noch keine Skills',
  bandSetting: 'Im Band',
  on: 'an',
  off: 'aus',
  show: 'Skills',
  bandIsOn: 'Skills erscheinen im Band.',
  bandIsOff: 'Skills erscheinen nur im Pane.',
  usage: 'Aufruf: /skill-log, /skill-log show, /skill-log band on|off',
}

/** The texts in `lang`. */
export const texts = (lang: Lang): typeof EN => (lang === 'de' ? DE : EN)
