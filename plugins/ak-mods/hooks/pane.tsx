import { atom, update } from 'claude-code'
import type { EngineInterface, RenderInput } from 'claude-code'

import { layout } from './band'
import { cardRows, drawable, segmentView } from './band-render'
import { languageFor, texts } from './i18n'
import { THEMES, themeOf } from './theme'

// A hairline as wide as its slot: the markup is wider than any pane, and the Svg element draws it
// at most as wide as its slot, one pixel high. `crispEdges` keeps its edges sharp inside the
// picture; where the app places the picture between two screen pixels (on a display without
// Retina), the app still spreads it over both, and no mod sets that position.
const ruleSvg = (color: string): string =>
  '<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="1" viewBox="0 0 4000 1" preserveAspectRatio="none" ' +
  `shape-rendering="crispEdges"><rect width="4000" height="1" fill="${color}"/></svg>`

// The surfaces that draw a `Select`: the mobile app draws none yet, and an element a surface does
// not know renders as nothing, so the table `resolve` answers is no guide.
const PICKER_SURFACES = new Set(['terminal', 'desktop', 'vscode'])

const EXPANDED = atom({ plugin: 'ak-mods', key: 'expanded' } as const, {})
const MENU = atom({ plugin: 'ak-mods', key: 'menu' } as const, {})

/** The warning for the mods the band dropped, titles in display order; undefined when all fit. */
const warning = (
  hidden: readonly string[],
  titles: ReadonlyMap<string, string>,
  t: ReturnType<typeof texts>,
): string | undefined =>
  hidden.length === 0 ? undefined : t.dropped(hidden.length, hidden.map(name => titles.get(name) ?? name).join(', '))

/**
 * Draws the Mods pane: one row per declared mod in the band's order, its head the title and its
 * triangle, the standard star and the switch; an open row can move up or down and, when its segment
 * lists actions, opens their `⋯` menu. Texts wrap.
 */
export async function renderPane($: EngineInterface, e: RenderInput<'Pane'>) {
  const draws = $.ui.resolve(e)
  const { Box, Button, Text } = draws
  // The reads subscribe the pane: a switch, a declare or a publish redraws it
  // (the list reads the switches and the declared mods).
  const [list, { value: expanded = {} }, { value: menu = {} }, { value: stored = {} }, { value: width = e.props.bodyColumns }, isMoved, , themeName] =
    await Promise.all([
      $.mods.list(),
      $.state.get({ plugin: 'ak-mods', key: 'expanded' }),
      $.state.get({ plugin: 'ak-mods', key: 'menu' }),
      $.state.get({ plugin: 'ak-mods', key: 'segments' }),
      $.state.get({ plugin: 'ak-mods', key: 'width' }),
      $.mods.isOrderMoved(),
      // Read for the subscription; the store decides, as for the order.
      $.state.get({ plugin: 'ak-mods', key: 'theme' }),
      $.store.get('theme'),
    ])

  // The cut the band makes, counted again here, on the surfaces that draw the
  // band. It counts with the band's width (see `bandWidth`) as `/ak-mods` or
  // the band's `mods` button last recorded it (a docked pane is narrower than the
  // band), the pane's own only before that is known: approximate after a
  // resize, until either records it again.
  const segments = drawable(list, stored)
  const isPictured = e.surface === 'desktop' && 'Svg' in draws
  const hidden =
    segments.length > 0 && (e.surface === 'terminal' || e.surface === 'desktop')
      ? layout(
          segments.filter(one => one.isPaneOnly !== true),
          width,
          isPictured,
        ).hidden
      : []
  const t = texts(await languageFor($))
  const theme = themeOf(themeName)
  // One value from fixed options: a pick runs `onPick` with the value; a surface without a picker
  // shows the value's label.
  const picker = (key: string, options: { value: string; label?: string }[], value: string, onPick: (picked: string) => void) =>
    PICKER_SURFACES.has(e.surface) && 'Select' in draws ? (
      <draws.Select
        key={`pick-${key}`}
        options={options}
        value={value}
        onSelect={onPick}
      />
    ) : (
      <Text key={`value-${key}`}>{options.find(option => option.value === value)?.label ?? value}</Text>
    )
  const dropped = warning(hidden, new Map(list.map(row => [row.name, row.title])), t)
  // Each row's current segment too, in its band colour: the pane draws on every
  // surface, the band only on the terminal and the desktop app.
  const current = new Map(segments.map(one => [one.name, one]))

  return (
    <Box flexDirection="column">
      {list.length === 0 && <Text dimColor>No AgentKit mods installed.</Text>}
      {list.map((row, at) => {
        const one = current.get(row.name)
        // A surface that draws pictures lists the card's rows under the segment, each value once, while
        // the row is open (a press on its triangle); closed, the segment alone. The terminal adds the detail after it.
        const isOpen = expanded[row.name] === true
        const rows = e.surface !== 'terminal' ? one?.card : undefined
        // The menu of actions: only an open card has one, and only a segment that lists actions.
        const actions = isOpen ? one?.actions : undefined
        const isMenuOpen = actions !== undefined && menu[row.name] === true

        // A row reads top to bottom: its head, what the mod does, its live segment, then what opens
        // under the head. The head opens as the desktop app's own cards do: a triangle after the
        // title, dim. On the right the standard star, then the switch: a mod's two settings side
        // by side. The switch is the one framed button and never shrinks: in a narrow pane the title
        // wraps instead. The desktop app draws a Button's label and never its children, so the
        // triangle and the star are glyph labels, and the title is text beside the triangle, in the theme's weight.
        // On a surface that draws pictures the theme's frame parts the mods: a `card` sits each on a
        // faint surface of its own, edged by a hairline, as grouped settings do; a `rule` draws a
        // hairline between two mods and nothing else. Both take the theme's card colours, which read
        // on a light and a dark theme alike. The terminal parts the mods by space.
        const isRuled = theme.frame === 'rule' && isPictured
        const surface =
          e.surface === 'terminal'
            ? { marginBottom: theme.density.terminalGap }
            : {
                // A rule parts the mods itself: the space above and below it is the padding alone.
                marginBottom: isRuled ? 0 : theme.density.cardGap,
                paddingX: isRuled ? 0 : theme.density.cardPaddingX,
                paddingY: theme.density.cardPaddingY,
                ...(theme.frame === 'card'
                  ? { borderStyle: 'round', borderColor: theme.card.border, backgroundColor: theme.card.fill }
                  : {}),
              }

        return (
          <Box key={`group-${row.name}`} flexDirection="column">
          {isRuled && at > 0 && 'Svg' in draws && (
            <draws.Svg key={`rule-${row.name}`} source={ruleSvg(theme.card.border)} alt="" height={1} />
          )}
          <Box key={`mod-${row.name}`} flexDirection="column" {...surface}>
            <Box flexDirection="row" alignItems="center" columnGap={2}>
              <Box flexDirection="row" alignItems="center" columnGap={1} flexGrow={1} flexShrink={1}>
                <Box flexShrink={1}>
                  <Text {...theme.title}>{row.title}</Text>
                </Box>
                <Button
                  key={`more-${row.name}`}
                  // The full-size triangles: the small ones read too slight beside a bold title. The
                  // text presentation selector keeps ▶ from drawing as an emoji.
                  label={isOpen ? '▼' : '▶\uFE0E'}
                  plain
                  dimColor
                  // One row open at a time: opening this one closes any other, so the pane stays short.
                  onPress={() => {
                    update($, EXPANDED, map => (map[row.name] === true ? {} : { [row.name]: true }))
                    // The menu belongs to the open card: a press that opens or closes a card ends it.
                    update($, MENU, () => ({}))
                  }}
                />
              </Box>
              <Box flexDirection="row" alignItems="center" columnGap={1} flexShrink={0}>
                {/* Set once and rarely changed: plain, and dim until it is set. */}
                <Button
                  key={`std-${row.name}`}
                  label={row.isStandard ? '★' : '☆'}
                  plain
                  dimColor={!row.isStandard}
                  onPress={() => $.mods.setStandard({ name: row.name, standard: !row.isStandard })}
                />
                <Button
                  key={`on-${row.name}`}
                  label={row.isOn ? t.on : t.off}
                  onPress={() => $.mods.set({ name: row.name, on: !row.isOn })}
                />
              </Box>
            </Box>
            {/* Small under the title: the size of the open card's note, which then differs by place. A
                step of air above it, so a long line does not run up against the switch. */}
            {(theme.summary === 'always' || isOpen) && (
              <Box marginTop="xs">
                <Text size="caption" dimColor>
                  {row.summary}
                </Text>
              </Box>
            )}
            {one !== undefined && (
              // The segment takes the room and wraps as a line; the button keeps its size at the end.
              <Box flexDirection="row" alignItems="center" justifyContent="space-between" columnGap={1} marginTop={1}>
                <Box flexGrow={1} flexShrink={1}>
                  {segmentView(draws, e.surface, one, `text-${row.name}`, theme, { flows: true })}
                </Box>
                {one.button !== undefined && (
                  <Button
                    key={`seg-${row.name}`}
                    label={one.button.label}
                    onPress={() => {
                      const button = one.button
                      // A command the host refuses changes nothing in the pane.
                      $.command.run({ command: button?.command ?? '', args: button?.args ?? '' }).catch(() => {})
                    }}
                  />
                )}
                {/* The hooks API has no menu element: the toggle is a dim glyph Button like the triangle,
                    and the actions are Buttons under the row, in place. */}
                {actions !== undefined && (
                  <Button
                    key={`menu-${row.name}`}
                    label="⋯"
                    plain
                    dimColor
                    onPress={() => update($, MENU, map => (map[row.name] === true ? {} : { [row.name]: true }))}
                  />
                )}
              </Box>
            )}
            {isMenuOpen && (
              <Box flexDirection="row" flexWrap="wrap" columnGap={1} marginTop={1}>
                {actions.map((action, index) => (
                  <Button
                    key={`act-${row.name}-${index}`}
                    label={action.label}
                    onPress={() => {
                      // A command the host refuses changes nothing in the pane.
                      $.command.run({ command: action.command, args: action.args ?? '' }).catch(() => {})
                      update($, MENU, () => ({}))
                    }}
                  />
                ))}
              </Box>
            )}
            {/* The detail on a line of its own: beside the segment it would squeeze both into columns. */}
            {one !== undefined && rows === undefined && one.detail !== undefined && (
              <Text key={`detail-${row.name}`} size="footnote" dimColor>
                {one.detail}
              </Text>
            )}
            {isOpen && rows !== undefined && (
              <Box flexDirection="column" marginTop={1}>
                {cardRows(draws, rows, `rows-${row.name}`)}
              </Box>
            )}
            {isOpen && (
              <Box marginTop={1}>
                {/* A note under the card, not its body: small, so an open card stays short. */}
                <Text size="caption" dimColor>
                  {row.details}
                </Text>
              </Box>
            )}
            {/* Set seldom: only an open card shows the settings, after the note that explains the mod
                and beside the other controls. A pick runs the mod's own command, which stores it and
                publishes again; no handler crosses from one plugin to another. A surface without a
                picker shows the value. */}
            {isOpen && one?.settings !== undefined && (
              // A step of air between the pickers: framed, they would touch one under the other.
              <Box flexDirection="column" rowGap="md" marginTop={1}>
                {one.settings.rows.map(setting => {
                  const command = one.settings?.command ?? ''
                  // The labels in one column, as wide as the longest, so the pickers line up as the
                  // card's values do. A desktop Box counts its width in text cells.
                  const column = Math.max(...(one.settings?.rows ?? []).map(other => other.label.length))

                  return (
                    <Box key={`set-${row.name}-${setting.key}`} flexDirection="row" alignItems="center" columnGap={1}>
                      <Box width={column} flexShrink={0}>
                        <Text dimColor>{setting.label}</Text>
                      </Box>
                      {picker(`${row.name}-${setting.key}`, setting.options, setting.value, picked => {
                        // A mod's own command stores its setting; one the host refuses changes nothing.
                        $.command.run({ command, args: `${setting.key} ${picked}` }).catch(() => {})
                      })}
                    </Box>
                  )
                })}
              </Box>
            )}
            {/* Moved seldom: only an open card shows the way, and only the ways it can go. Arrows,
                not triangles: the open card's own ▼ closes it. */}
            {isOpen && list.length > 1 && (
              <Box flexDirection="row" columnGap={1} marginTop={1}>
                {at > 0 && (
                  <Button key={`up-${row.name}`} label={t.up} onPress={() => $.mods.move({ name: row.name, by: -1 })} />
                )}
                {at < list.length - 1 && (
                  <Button key={`down-${row.name}`} label={t.down} onPress={() => $.mods.move({ name: row.name, by: 1 })} />
                )}
              </Box>
            )}
          </Box>
          </Box>
        )
      })}
      {/* The theme is the whole pane's, not a mod's: under the mods; the band's warning and the
          footnote stay last. A pick stores it for every chat here, not through `/ak-mods theme`:
          the desktop app refuses a command run from the pane, and a busy chat would queue it. */}
      <Box flexDirection="row" alignItems="center" columnGap={1} marginTop={1}>
        <Text dimColor>{t.theme}</Text>
        {picker('theme', THEMES.map(one => ({ value: one.name, label: one.label })), theme.name, picked => {
          // The store decides; the state changes only once it holds, so every drawing redraws with it.
          void $.store
            .set('theme', picked)
            .then(() => $.state.set({ plugin: 'ak-mods', key: 'theme' }, picked))
            .catch(() => {})
        })}
      </Box>
      {dropped !== undefined && <Text dimColor>{dropped}</Text>}
      {isMoved && (
        <Box marginTop={1}>
          <Button key="reset-order" label={t.reset} plain dimColor onPress={() => $.mods.resetOrder()} />
        </Box>
      )}
      {/* A footnote to the whole pane, not to the last mod: set apart by space alone, small and dim. */}
      <Box marginTop={1}>
        <Text size="caption" dimColor>
          {t.footer}
        </Text>
      </Box>
    </Box>
  )
}
