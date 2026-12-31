# Writing an AgentKit mod

> The contract every AgentKit mod follows, so the Mods pane can switch it on and off per chat.

## What a mod is

A mod is a plugin whose hooks module changes Claude Code's own interface: a segment in the shared
band above the prompt, a pane, a status entry, a slash command, a model tool. Each mod is its own
plugin (`plugins/ak-<name>/`), installable on its own. `ak-mods` lists every mod that declared
itself and holds one switch per mod for the current chat. A mod is off until someone turns it on,
unless it is marked standard.

## plugin.json and hooks.json

Beside the usual `name`, `description` and `version`, a mod's `.claude-plugin/plugin.json` lists
`ak-mods` as a dependency:

```json
{
  "name": "ak-example",
  "dependencies": ["ak-mods"]
}
```

`hooks/hooks.json` names the hooks module that holds the recipe below:

```json
{ "modules": ["./register.tsx"] }
```

Installing the mod then brings the switcher along. When a session loads the mod from a development
folder (`--plugin-dir`, the mods folder) next to `ak-mods`, the engine lays the `ak-mods` contract
into `.claude-plugin/types/ak-mods/`. That types `$.mods`, the segment it takes, and the
`state.set` hook on `ak-mods`'s `on` switches for `tsc` and the editor; without the dependency,
`$.mods` does not type-check. A mod
needs `"types"` in its `plugin.json` only if it adds a noun of its own to `$`.

`claude plugin validate` checks the mod's own code. It lists the mod's hooks, the
`state.set{plugin=ak-mods, key=on}` hook among them, and its calls on `$`, the `$.mods` ones
among them. Nothing in the mod has to change for it.

## The recipe

Copy this into `hooks/register.tsx`, rename `ak-example`, `example` and `Example` to your mod's
name, and drop the parts your mod does not have (the tool, the agent type, the pane).

```tsx
import type { Register } from 'claude-code'

export const register: Register = on => {
  const NAME = 'ak-example'
  const TOOL = { name: 'probe', description: 'Answers a probe.' }

  // Whether ak-mods switches this mod: false once its declare was refused or
  // threw (no ak-mods loaded, or it failed). Then the mod runs on.
  let isSwitched = true
  // Counts this mod's switch changes, so a republish scheduled for one change
  // is dropped once another followed it. A read of the switch in the delayed
  // call has been seen to answer as of the earlier change; the count does not
  // depend on that read.
  let switches = 0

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

  // The mod's part of the shared band. ak-mods draws it while the mod is on
  // and clears it on switch-off and when the chat ends. Publish it again
  // whenever what it shows changes.
  const SEGMENT = { text: 'Example segment', tone: 'ok' } as const

  // Publishes while ak-mods switches the mod and it is on. A publish that
  // throws hands the drawing back to the mod's own band (fail-open).
  const publish = async (isOn: () => Promise<boolean>, send: () => Promise<void>) => {
    if (!isSwitched || (await isOff(isOn))) return
    try {
      await send()
    } catch {
      isSwitched = false
    }
  }

  on('session.start', async ($, e, next) => {
    try {
      isSwitched = await $.mods.declare({
        name: NAME,
        title: 'Example',
        summary: 'Shows a segment in the band above the prompt.',
        details: 'The segment says hello. /example turns the mod on and opens its pane.',
      })
    } catch {
      isSwitched = false
    }
    await $.command.register({ name: 'example', description: 'Turn the example on and open its pane', immediate: true })
    // The tool exists only once the mod is on: here, or when it is switched on.
    if (!(await isOff(() => $.mods.isOn({ name: NAME })))) await $.tool.register(TOOL)
    await publish(() => $.mods.isOn({ name: NAME }), () => $.mods.segment(SEGMENT))

    return next(e)
  })

  // /clear, /resume and /branch end the chat, and ak-mods clears every
  // segment with it: publish again once the end has passed. A `session.end`
  // hook, not `classic.SessionStart`: where Claude Code's built-in guard
  // loads, a user's mod gets no classic event. A publish for a mod that is
  // off is not drawn.
  on('session.end', async ($, e, next) => {
    $.clock.after(0, () => {
      publish(() => $.mods.isOn({ name: NAME }), () => $.mods.segment(SEGMENT)).catch(() => {})
    })

    return next(e)
  }).catch(($, e, next) => next(e))

  // The mod's own band, drawn only while ak-mods does not switch the mod:
  // otherwise ak-mods draws its segment, never both.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (isSwitched) return next(e)

    const { Text } = $.ui.resolve(e)

    return <Text>Example band</Text>
  })

  // The mod's own command turns it on, then does what it does.
  on('command.run', { command: 'example' }, async $ => {
    if (await isOff(() => $.mods.isOn({ name: NAME }))) await $.mods.set({ name: NAME, on: true })
    await $.ui.open({ id: NAME, title: 'Example' })

    return { text: 'Example is on.' }
  })

  // A tool registered earlier in this chat answers that the mod is off.
  on('tool.call', { tool: 'mcp__ak-example__probe' }, async ($, e, next) => {
    if (await isOff(() => $.mods.isOn({ name: NAME }))) {
      return { result: `${NAME} is off in this chat. The person can turn it on with /ak-mods.` }
    }

    return { result: 'Probed.' }
  }).catch(($, e, next) => next(e))

  // The model's view while off: a tool registered earlier waits behind
  // ToolSearch, the agent type is not offered.
  on('tool.describe', { tool: 'mcp__ak-example__probe' }, async ($, e, next) =>
    (await isOff(() => $.mods.isOn({ name: NAME })))
      ? { description: 'Off in this chat. Do not call it.', isDeferred: true }
      : next(e),
  )
  on('agent.offer', { agent: 'ak-example:helper' }, async ($, e, next) =>
    (await isOff(() => $.mods.isOn({ name: NAME }))) ? { isOffered: false } : next(e),
  ).catch(($, e, next) => next(e))

  // This mod's switch changed, and the write landed: register or describe
  // its tool afresh; when on, publish its segment again (ak-mods cleared it
  // at the switch-off); when off, clear its status line and close its pane.
  // The publish runs off this hook: from inside it, within ak-mods's `set`,
  // a segment call resolves without reaching ak-mods.
  on('state.set', { plugin: 'ak-mods', key: 'on' }, async ($, e, next) => {
    const done = await next(e)
    const isOn = e.value[NAME] === true
    if (isSwitched && done.value?.isSet === true && isOn !== (e.previous?.[NAME] === true)) {
      const change = ++switches
      if (isOn) {
        await $.tool.register(TOOL)
        $.clock.after(0, () => {
          if (change !== switches) return
          // A publish that failed hands the drawing back: draw the own band.
          publish(async () => true, () => $.mods.segment(SEGMENT)).then(() => $.ui.invalidate('ui.render'))
        })
      }
      $.ui.invalidate('tool.describe')
      if (!isOn) {
        $.ui.status(undefined)
        await $.ui.close({ id: NAME })
      }
    }

    return done
  }).catch(($, e, next) => next(e))
}
```

## The rules

- **Fail-open.** A mod that `ak-mods` does not switch runs as on. Without `ak-mods`, `$.mods` is
  missing and every call on it throws; `isOff` turns that into "on". `declare` sits in its own
  `try`: when it resolves `false` (`ak-mods` refused the mod) or throws, `isSwitched` turns false,
  `isOff` answers "on" from then on, and the mod's command does not ask `ak-mods` to switch it. So
  a mod loaded alone (while you develop it), or one `ak-mods` refused, behaves as on and never
  throws, and its command's "is on" is true.
- **`isOff` takes the call, not `$`.** The engine lets `$` be passed only to a function declared at
  the top of the module, and the test kit loads an inline plugin's `register` on its own, without
  the rest of its file. A helper inside `register` that receives the call is valid in both, so the
  same code runs in a mod and in the tests.
- **The band is shared.** `ak-mods` owns one band above the prompt for all mods. A mod does not draw
  a band beside it: it publishes one segment with `$.mods.segment(...)`, and `ak-mods` draws the
  segments of the switched-on mods. A segment is plain data: `text`, optional `parts` (the text cut
  into runs `{ text, tone? }`, so a label draws dim beside its value; joined they must read as
  `text`, else `text` draws in one run), optional `rich` (the segment as the desktop app draws it,
  in place of `text` and `parts`: runs as in `parts`, and a run with a `ring` from 0 to 100 draws as
  a ring filled that far, one with an `icon` (`id`, `copy`, `check`, `clock`, `flame`, `snowflake`,
  `tasks`, `note` or `zap`) as that line icon from ak-mods' own set, its `text` what a reader that
  cannot see the picture gets; the terminal draws `text`, and the band counts its room by what each draws,
  a ring or an icon as three cells, a character there as 0.95 of a cell), optional `card` rows `{ label,
  value }` (the card the Mods pane shows on the desktop app, where a press on the segment's text
  opens its row, its plain runs: a run in a colour stays text so it keeps it, a dim run too unless
  no run is plain, and then it is the press: dim labels in one column beside their values; without
  rows the card shows `detail`, a line a part; the Mods pane on the desktop app lists the rows in
  place of the detail, in a row opened by its triangle), an optional `compact` `{ text, parts?,
  rich? }` (the segment as the band draws it when it is short of room, before it takes a second row:
  what must stay readable at a glance, labels gone; its button then draws on the compact text on the
  desktop app, with no hotkey, and the terminal leaves the button out; without it the segment draws
  in full), an optional `detail` (more of the same state, shown dim after the text in the Mods pane
  only, never in the band), optional `settings` `{ command, rows }` (each row `{ key, label, value,
  options: { value, label? }[] }`, one word for the key and each value, `value` one of the options:
  a picker in the mod's open card in the Mods pane, the value as text on the mobile app; a pick runs
  `command` with `<key> <value>`, so the mod's own slash command stores the setting and publishes
  again; settings not all well formed are left out), an optional `tone` (`ok`, `warn`, `alert`,
  `info` or `dim`; `ak-mods` picks the colour, and `ok` stays the text colour; a part without a tone
  takes the segment's), an optional `priority` (default 5; higher stays longer when the band drops
  segments, but it never sets a segment's place) and at most one `button` in the band (`label`, an
  optional `hotkey`, the `command` it runs, its `args`, and `isPaneOnly` for an action seldom taken,
  which the Mods pane shows and the band leaves out, room included, and `isOnText` for a segment
  whose one action is plain from what it shows, such as copying an id: on the desktop app the text
  itself is the button, hotkey with it). The button runs a slash command the mod already answers, so
  no handler crosses from one plugin to another. `isPaneOnly` on the segment itself keeps all of it
  out of the band: the Mods pane alone shows it, button and settings included, for a mod with
  nothing to show that still offers a way in, such as an empty list. A segment is one line: a
  control character (a newline, ESC) in the text, a part, the detail or the label draws as a space,
  and a `hotkey` that is not exactly one printable character is left out. When two shown mods ask
  for one hotkey, the first shown keeps it; a mod dropped from the band takes none, a mod drawn
  compact takes none (another may then take it), and `m` is the band's own `mods` button's, never a
  mod's. A segment has one button in the band; more actions go in an optional `actions` list, `{
  label, command, args? }[]`. The Mods pane draws a dim `⋯` button beside the segment's own in the
  open card, and a press shows the actions as buttons under the row, in place; a second press,
  running an action, or opening, closing or switching the card closes them. They are never drawn in
  the band, carry no hotkey, and run a slash command the mod already answers, as the button does.
  One action not well formed drops the whole list, as with `settings`.
- **One segment per mod.** Publishing again replaces it; `$.mods.segment(undefined)` clears it.
  `ak-mods` clears it itself when the mod is switched off and when the chat ends, whatever ends it.
  So the mod publishes at `session.start`, again whenever what the segment shows changes, after a
  switch-on, and after `/clear`, `/resume` and `/branch` (a `session.end` hook). It publishes
  nothing while off.
- **No `classic.*` hooks.** Where Claude Code's built-in guard `cc-plugin-sec-default` loads (a
  machine with managed settings, or a Team or Enterprise login), a hook on a `classic.<Event>` of a
  mod the user installed never runs. The recipe republishes from `session.end` instead, which every
  `/clear`, `/resume` and `/branch` raises.
- **Nothing Claude must know only in `prompt.compose`.** The same guard can pass a user-installed
  mod's `prompt.compose` hook by, and the session then shows `<mod>: its prompt.compose hook was
  skipped. "cc-plugin-sec-default" runs first and sent the event on past it.` A rule Claude has to
  follow rides in the `prompt.submit` context instead; `ak-todo` heads its list with its rules and
  adds no system-prompt section at all.
- **No `skill.prompt` or `prompt.attachment` hooks either.** The same guard passes a user-installed
  mod's hooks on both by, with the same skipped line. What a mod needs from them comes from events
  that reach it: `ak-skills` counts skills from `tool.call` on `Skill` and from `prompt.submit`'s
  `command`, and does without subagent preloads and hook-injected context.
- **A publish from inside a call `ak-mods` made does not reach `ak-mods`; schedule it off the hook
  with `$.clock.after(0, ...)`.** A `state.set` hook on the switches runs inside `ak-mods`'s own
  `set`, and a command that a segment's button or a settings pick runs (in the band or the Mods
  pane) runs inside `ak-mods`'s own `$.command.run`: in both, a segment call resolves without being
  stored. The delay has to be the mod's own: scheduled by `ak-mods` it stays inside its call. The
  `session.end` republish waits the same way, so it lands after `ak-mods` has cleared the segments.
  A switch-off right after has been seen to read as on in the delayed call, so the recipe counts the
  switch changes and drops a publish scheduled for an earlier one.
- **When the band runs out of room** it degrades in steps: one row; then one row with every
  segment that has a compact form in it; then two rows, never more; then
  the segments with the lowest priority drop out (of equal ones the last shown first), the others
  keeping their places, and the `mods` button that ends the band counts them (`mods +2`). It
  opens the Mods pane, which names the dropped mods: `N mods do not fit the band: …`.
  There is no toast.
- **The user sets the order, not the mod.** The band and the Mods pane show the mods in one order
  for every chat: AgentKit's default (`DEFAULT_ORDER` in `plugins/ak-mods/hooks/switches.ts`) until
  the user moves a mod in the pane. A mod the order does not name comes last, by title. A new
  AgentKit mod gets a default place by adding its name to `DEFAULT_ORDER`; once the user has moved
  any mod, the stored order holds every name then in the default, and a name added later follows
  them at the end.
- **The band draws on the terminal and the desktop app**, the two apps that draw `AbovePrompt`.
  Every row of the Mods pane also shows its mod's current segment and button, on every surface.
- **The mod's own band is the fail-open path.** While `isSwitched` is false (no `ak-mods`, or it
  refused the mod), the mod draws its own single band and publishes nothing. A publish that throws
  turns `isSwitched` false, so the mod draws its own band again. While `isSwitched` is true it
  draws no band: one owner at a time, never two bands.
- **Other drawings** (a pane, a status entry) read `ak-mods`'s `on` switches first. The read
  subscribes the drawing, so switching the mod on or off redraws it without a reload. While off, a
  drawing returns `next(e)` and draws nothing.
- **A colour the mod draws itself comes from the theme.** A segment hands tones, and `ak-mods`
  colours them. What the mod draws on its own (its band while `ak-mods` does not switch it, its
  pane) takes the colours of the theme the person picked with `/ak-mods theme`: `$.mods.theme()`
  answers its `name`, the desktop tone text `text` (`warn`, `alert`, `info`), the ring and icon
  pairs `rings` and the card surface `card` (`border`, `fill`). The terminal keeps its theme keys
  (`warning`, `error`, `suggestion`). The call reads `ak-mods`'s theme, so a drawing that makes it
  redraws on a pick. The member is optional in the contract, so a stand-in written before it still
  type-checks: call it as `$.mods.theme!()` (the hooks loader refuses `$.mods.theme?.()`, an event
  of `$` read without a call) inside a `try` in a top-level function declaration, and fall back to
  `standard`'s colours, kept in the mod, when it throws: without `ak-mods`, `$.mods` is missing,
  and an `ak-mods` older than 1.78.0 has no `theme`. `desktopTones` in
  `plugins/ak-ci/hooks/register.tsx` and `cardColours` in `plugins/ak-todo/hooks/register.tsx` do
  this.
- **Every other hook** returns `next(e)` while off, except the mod's own `tool.call` (below).
- **The mod's own command turns it on**, then does what it does. Commands stay listed while the
  mod is off. Register it with `immediate: true`, or it waits until a running turn has ended.
- **Model tools are registered once the mod is switched on.** `session.start` registers the tool
  when the mod is on, and the `state.set` hook registers it when the mod is switched on
  (`$.tool.register` works mid-session, from the next prompt on). A tool cannot be unregistered:
  after a switch-off it stays registered but deferred, `tool.describe` moving it behind ToolSearch
  with a note that it is off, and its `tool.call` answers that the mod is off in this chat and can
  be turned on with `/ak-mods`.
- **Agent types are hidden while off:** `agent.offer` answers `{ isOffered: false }`.
- **A switch change** reaches a mod outside a drawing through a `state.set` hook on `ak-mods`'s
  `on` key. It acts only on a write that landed (`done.value?.isSet`; a missed write is raised
  again) and only when the mod's own switch changed. Then the hook registers the tool and schedules
  the publish when on, asks for `tool.describe` again (the engine caches its answer) and, when
  off, clears the mod's status line with `$.ui.status(undefined)` and closes its pane with
  `$.ui.close`. The hook reads the switches from `e.value` and may ask `$.mods.isOn` or
  `$.mods.list`, but never calls `$.mods.set`: the write that raised it may be the chat's restore,
  which waits for the hook while `set` waits for the restore.
- **Gating hooks** (`tool.call`, `agent.offer`, `state.set`, and the `session.end` hook of the
  republish after `/clear`, `/resume` and `/branch`) carry `.catch(($, e, next) => next(e))`: a
  guard that fails leaves the mod on, as fail-open asks.
- **Texts follow the person's language.** What a person reads (the segment, the card, toasts, the
  declared title, summary and details, the command's description) comes in English and German.
  Each mod reads the language in its own `hooks/i18n.ts`: Claude Code's `language` setting from
  `$.config.list()`, else `LC_ALL`, `LC_MESSAGES` or `LANG`, else English. The system's language
  is out of reach: on macOS the runtime reports `en-US` whatever the system is set to. The language
  is read at the session's start; the declare, made then, keeps it until the next session. Short
  codes such as `ctx` and `5h` stay as they are. `$.env.get` takes each name written out, and a
  helper that takes `$` from an imported file is a function declaration, as the hooks loader
  follows `$` only into those.
- **`$` reaches a helper only through a top-level declaration.** In the module's own file too: a
  `$` passed to an arrow or to a closure inside `register` stops the module from loading
  (`$ is passed to "…", which is not a function declared at the top of this file`). A mod with state
  of its own keeps it in one object that `register` creates and passes along, and its helpers
  (`refresh($, watch, gate)`, `show($, watch, gate)`) are function declarations at the top;
  `plugins/ak-ci/hooks/register.tsx` does this. Inside such a helper, a callback that spells
  `$.clock.after(…)` or passes `$` on to another top-level declaration is fine.
- **A tool call's fields sit on the event itself.** A `tool.call` hook on `Bash` reads the command
  as `e.command`, not `e.input.command`; the types in the engine's `claude-code.d.ts` name each
  tool's fields.
- **The desktop app draws a hooks module's UI its own way.** What it ignores, pads or wraps
  differently from the terminal is collected in
  [Desktop renderer quirks](../solutions/best-practices/desktop-renderer-quirks-hooks-ui-2026-10-29.md);
  read it before laying out a segment or a card.

## Testing

`ak-mods` cannot be loaded inline in another plugin's tests, so a mod's own `claude plugin test`
runs without it and covers the "on" path and its own band. The off path and the shared band are
proven once, against the real `ak-mods`: `plugins/ak-mods/tests/fixture/mod.tsx` is this recipe as
`ak-fixture`. Its folder is a test-only harness plugin at version `0.0.0`, outside the
repository's version bump and the marketplace.

```bash
claude plugin validate plugins/ak-example
claude plugin test plugins/ak-example
# The recipe itself: with ak-mods (contract tests), and with no ak-mods at all
claude plugin test plugins/ak-mods
claude plugin test plugins/ak-mods/tests/fixture
```

`tests/contract.test.tsx` loads the fixture with `ak-mods`: off draws nothing and leaves the
engine's drawing, switching on shows the segment in the shared band without a reload, a mod on from
the start shows it, switching off clears it, a quick switch-off drops the scheduled publish,
`/branch` and `/clear` keep the segment of a mod that stays on, after `/resume` it shows before the
next turn, the command turns the mod on, the tool is registered only once the mod is on, after
switching off it is hidden and its call says how to turn the mod on, the agent type is withheld
while off, switching off closes the pane and clears the status line, a switch write that did not
land changes nothing, and a `declare` that `ak-mods` refuses or that throws leaves the mod on and
drawing its own band.
`tests/fixture/fail-open.test.tsx` loads it without `ak-mods` and finds it on, drawing its own band.
When you change the recipe, change the fixture with it. This prints nothing while the two match:

```bash
diff <(sed -n '/^import/,$p' plugins/ak-mods/tests/fixture/mod.tsx |
  sed 's/fixture/example/g; s/Fixture/Example/g') \
  <(sed -n '/^```tsx$/,/^```$/p' docs/mods/writing-a-mod.md | sed '1d;$d')
```

To test a mod's publish path in its own tests, stand in for `ak-mods`, as
`plugins/ak-keepwarm/tests/keepwarm.test.tsx` does. The stand-in is a test-only inline plugin:

- It is named `ak-mods`, at `tier: 'user'`, where the real `ak-mods` loads. Only under that name
  are the switches it writes `ak-mods`'s state, which the mod's `state.set` hook on
  `{ plugin: 'ak-mods', key: 'on' }` hears. At `prepend` or `append` the engine treats it as an
  organization's mod, whose calls a person's hooks never hear: the switch lands, the hook stays
  silent, and a test of switching back on fails.
- Its `engine.create` hook adds a fake `mods` noun: `declare` switches the mod on, `isOn` and `set`
  read and write the `on` switches, and `segment` reports each segment as a toast the test reads.
- It registers a command (`/stand-in on|off|…`) that the test runs to switch the mod. The test's
  own `$` carries no plugin's nouns.
- It answers `theme` when the test checks the mod's own colours: with colours no preset has, so
  only a read of the theme draws them (`refusing` in `plugins/ak-ci/tests/ci.test.tsx`, whose
  `declare` resolves false, so the mod draws its own band), or with each preset's (`ak-todo`'s
  stand-in, `/stand-in compact`). A mod test without the stand-in finds `standard`'s colours.
- It models the blind spot above: a `segment` call made while its `set` runs is dropped. A
  stand-in that stores it would pass a mod that publishes from inside the switch hook, which the
  real `ak-mods` loses.

What the test kit gives a test, and what it does not:

- **The test's own `$` carries the engine's events, not the host's nouns.** It has no `process`,
  `http` or `fs`, and it raises an event with its input object (`$.prompt.submit({ text, wait,
  origin })`), not with a plugin's arguments. A helper module that takes `$` (a module that runs a
  CLI, say) is tested with a `$` of its own that carries the nouns it uses, as
  `plugins/ak-ci/tests/gitlab-provider.test.ts` does with `{ process: { run }, session: { cwd } }`.
- **Inside the mod, the host's calls go through hooks the test registers.** A mod's
  `$.process.run(argv, init)` reaches the test's `on('process.run', (_, e) => ({ value: … }))`,
  with `e.argv` and `e.init`; a call such as `prompt.read` answers `{ value }` the same way, an
  event such as `prompt.fill` answers its result (`{ isFilled }`). Answer by the joined argv and
  record each call, and a test can count fetches.
- **The texts are English unless the test says otherwise.** `mock.env(on, { LANG: 'de_DE.UTF-8' })`
  runs the mod in German, for tests that pin the German strings.
- **`mock.clock` runs the timers due at one moment one after another**, so two triggers in the
  same moment do not race in a test. Guard against the race in the code anyway (claim the work
  before the first `await`), and keep a test that pins the outcome.
