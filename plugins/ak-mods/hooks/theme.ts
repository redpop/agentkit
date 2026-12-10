import type { Space } from 'claude-code'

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
  /**
   * Pane spacing: a card's padding and the space under it, on the desktop and the terminal. A number
   * is cells; a step (`'sm'`) is sized by each surface, finer than a cell on the desktop.
   */
  density: { cardPaddingX: Space; cardPaddingY: Space; cardGap: Space; terminalGap: Space }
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

/**
 * Plainer and tighter: the card keeps its hairline and drops its fill, sits closer to the next, and
 * a ring at rest draws in a softer ink. The tones keep standard's colours: what they mean stays.
 */
export const COMPACT: ModsTheme = {
  name: 'compact',
  rings: {
    ...STANDARD.rings,
    ok: { light: '#55534d', dark: '#c4c2bb' },
    track: { light: '#e6e3dd', dark: '#3a3936' },
  },
  text: STANDARD.text,
  card: { border: 'rgba(127,127,127,0.16)', fill: 'rgba(127,127,127,0)' },
  density: { cardPaddingX: 1, cardPaddingY: 'sm', cardGap: 'sm', terminalGap: 1 },
}

/**
 * More colour: violet is the primary, a hue no tone means, so a ring at rest reads as AgentKit's own
 * and never as a warning. The card takes a violet tint; the tones run a step more saturated.
 */
export const VIVID: ModsTheme = {
  name: 'vivid',
  rings: {
    ok: { light: '#7448c4', dark: '#b598f2' },
    warn: { light: '#b86f00', dark: '#f2ae3c' },
    alert: { light: '#c8261f', dark: '#ff6e63' },
    info: { light: '#1f66c2', dark: '#6cb0ff' },
    dim: STANDARD.rings.dim,
    track: { light: '#e2daf2', dark: '#453b5c' },
  },
  text: { warn: '#c98418', alert: '#de4238', info: '#3a80d9' },
  card: { border: 'rgba(124,77,204,0.28)', fill: 'rgba(124,77,204,0.07)' },
  density: STANDARD.density,
}

/** Every preset, `standard` first: the order of the picker. */
export const THEMES: readonly ModsTheme[] = [STANDARD, COMPACT, VIVID]

/** The preset named `value`, else `standard`: a name no preset has any more draws today's look. */
export const themeOf = (value: unknown): ModsTheme => THEMES.find(theme => theme.name === value) ?? STANDARD
