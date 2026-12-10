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
  /** The card's Ink border style on the desktop, none when unset; `hover` its border colour under the pointer. */
  shape: { border?: string; hover?: string }
  /** The title's look; `color` draws on the desktop only, where a raw colour cannot miss light or dark. */
  title: { bold?: true; size?: 'body' | 'heading'; weight?: 'medium' | 'semibold' | 'bold'; color?: string }
  /** The on/off switch's Button variant; unset is the neutral Button. */
  switch?: 'primary'
  /** When a card shows its summary under the title: always, or only while it is open. */
  summary: 'always' | 'open'
  /**
   * The desktop draws these tones' runs on a tint of their own, in the band and the pane; the
   * terminal never. A tint is a background, so the band's cell count does not change.
   */
  chips?: { warn: string; alert: string; info: string }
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
  shape: { border: 'round' },
  title: { bold: true },
  summary: 'always',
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
  // Square corners and a lighter title read plainer; the summary waits until a card is opened.
  shape: { border: 'single' },
  title: { weight: 'medium' },
  summary: 'open',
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
  // One violet for the title and the hover border: it reads on light (4.1:1) and dark (3.5:1) alike.
  shape: { border: 'round', hover: '#8b63d9' },
  title: { bold: true, size: 'heading', color: '#8b63d9' },
  switch: 'primary',
  summary: 'always',
  // Faint, so a tone's text keeps about its contrast on the tint.
  chips: { warn: 'rgba(201,132,24,0.12)', alert: 'rgba(222,66,56,0.12)', info: 'rgba(58,128,217,0.12)' },
}

/** Every preset, `standard` first: the order of the picker. */
export const THEMES: readonly ModsTheme[] = [STANDARD, COMPACT, VIVID]

/** The preset named `value`, else `standard`: a name no preset has any more draws today's look. */
export const themeOf = (value: unknown): ModsTheme => THEMES.find(theme => theme.name === value) ?? STANDARD
