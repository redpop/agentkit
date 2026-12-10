import type { ModsTone } from '../types'

/** A colour for the light appearance and one for the dark. */
export type Pair = { light: string; dark: string }

/**
 * How the Mods pane and the band look: every colour and spacing ak-mods draws with. One theme
 * stands for every chat; mods hand tones, not colours, so a theme changes none of them.
 */
export type ModsTheme = {
  /** One word: the value stored and the option's value. */
  name: string
  /**
   * Desktop ring and icon colours. A picture switches light and dark by its own colour-scheme
   * query, as the desktop gives the band no light or dark signal. `ok` is the primary colour.
   */
  rings: Record<ModsTone, Pair> & { track: Pair }
  /**
   * Desktop text colours of the tones that have one. Text gets no light or dark signal and no theme
   * key there, so each is one colour between a ring's light and dark ones, read on either.
   */
  text: { warn: string; alert: string; info: string }
  /** Desktop card surface, the secondary colour: one value each, as it must read on light and dark. */
  card: { border: string; fill: string }
  /** Pane spacing in cells: a card's padding and the space under it, on the desktop and the terminal. */
  density: { cardPaddingX: number; cardPaddingY: number; cardGap: number; terminalGap: number }
}

const INK: Pair = { light: '#2b2a27', dark: '#ecebe6' }

/** Today's look. A ring at rest draws in the text colour, as a tone does. */
export const STANDARD: ModsTheme = {
  name: 'standard',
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
}

/** Every preset, `standard` first: the order of the picker. */
export const THEMES: readonly ModsTheme[] = [STANDARD]

/** The preset named `value`, else `standard`: a name no preset has any more draws today's look. */
export const themeOf = (value: unknown): ModsTheme => THEMES.find(theme => theme.name === value) ?? STANDARD
