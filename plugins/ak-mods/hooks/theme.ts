import type { Space } from 'claude-code'

import type { ModsColourPair as Pair, ModsThemeColours } from '../types'

/**
 * How the Mods pane and the band look: every colour and spacing ak-mods draws with. One theme
 * stands for every chat; mods hand tones, not colours, so a theme changes none of them.
 */
export type ModsTheme = ModsThemeColours & {
  /** What the picker and `/ak-mods theme` show: a name, the same in every language. */
  label: string
  /**
   * Pane spacing: a card's padding and the space under it, on the desktop and the terminal. A number
   * is cells; a step (`'sm'`) is sized by each surface, finer than a cell on the desktop.
   */
  density: { cardPaddingX: Space; cardPaddingY: Space; cardGap: Space; terminalGap: Space }
  /**
   * How a surface that draws pictures parts the mods: each on a `card`, a faint surface edged by a
   * hairline, or a `rule`, a hairline between them and nothing else. The desktop app rounds every
   * border it draws, so a rule is the one plain edge it has. The terminal parts them by space.
   */
  frame: 'card' | 'rule'
  /** The title's weight. */
  title: { bold?: true; weight?: 'medium' | 'semibold' | 'bold' }
  /** When a card shows its summary under the title: always, or only while it is open. */
  summary: 'always' | 'open'
}

const INK: Pair = { light: '#2b2a27', dark: '#ecebe6' }

/** Today's look. A ring at rest draws in the text colour, as a tone does. */
export const STANDARD: ModsTheme = {
  name: 'standard',
  label: 'Standard',
  rings: {
    ok: INK,
    warn: { light: '#b7791f', dark: '#e3a53b' },
    alert: { light: '#c53030', dark: '#f0675c' },
    info: { light: '#2b6cb0', dark: '#64a7ea' },
    dim: { light: '#9a968d', dark: '#8a877f' },
    track: { light: '#d9d6cf', dark: '#4a4945' },
  },
  text: { warn: '#cd8f2d', alert: '#db4c46', info: '#4889cd' },
  // A translucent grey reads on a light and a dark theme alike.
  card: { border: 'rgba(127,127,127,0.22)', fill: 'rgba(127,127,127,0.06)' },
  density: { cardPaddingX: 1, cardPaddingY: 1, cardGap: 1, terminalGap: 2 },
  frame: 'card',
  title: { bold: true },
  summary: 'always',
}

/**
 * Plainer and tighter: no card, a hairline between the mods instead, less space around them, and a
 * ring at rest draws in a softer ink. The tones keep standard's colours: what they mean stays.
 */
export const COMPACT: ModsTheme = {
  name: 'compact',
  label: 'Compact',
  rings: {
    ...STANDARD.rings,
    ok: { light: '#55534d', dark: '#c4c2bb' },
    track: { light: '#e6e3dd', dark: '#3a3936' },
  },
  text: STANDARD.text,
  card: { border: 'rgba(127,127,127,0.16)', fill: 'rgba(127,127,127,0)' },
  density: { cardPaddingX: 1, cardPaddingY: 'sm', cardGap: 'sm', terminalGap: 1 },
  // A rule between the mods and a lighter title read plainer; the summary waits until a card is opened.
  frame: 'rule',
  title: { weight: 'medium' },
  summary: 'open',
}

/** Every preset, `standard` first: the order of the picker. */
export const THEMES: readonly ModsTheme[] = [STANDARD, COMPACT]

/** The preset named `value`, else `standard`: a name no preset has any more draws today's look. */
export const themeOf = (value: unknown): ModsTheme => THEMES.find(theme => theme.name === value) ?? STANDARD

/** What `$.mods.theme()` hands a mod: the colours alone, as copies, so no caller changes a preset. */
export const coloursOf = ({ name, rings, text, card }: ModsTheme): ModsThemeColours => ({
  name,
  rings: Object.fromEntries(Object.entries(rings).map(([tone, pair]) => [tone, { ...pair }])) as ModsThemeColours['rings'],
  text: { ...text },
  card: { ...card },
})
