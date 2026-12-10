# Mod switcher (`ak-mods`)

Turns AgentKit mods on or off for the current chat, and draws the one band they share.

Requires Claude Code 2.1.309 or later (hooks-module support).

## Command

`/ak-mods` opens the **Mods** pane, or closes it while it is the pane shown. A Mods pane behind
another tab is brought forward.

`/ak-mods theme <name>` picks the theme of the pane, the band and the colours mods draw themselves,
for every chat (see [Theme](#theme)); `/ak-mods theme` alone, or with a name no theme has, lists
the themes and the active one and changes nothing.

## Pane

One row per mod that declared itself, in the order the band shows them (see [Order](#order)). Its
head is the title with a triangle after it, `▶` closed and `▼` open, as the desktop app's own cards
have it, and on the right the standard star, then the on/off switch; the summary follows, in small
dim type (the `compact` theme shows it only in an open row). A switched-on mod that publishes a
segment also shows it below, in its band colour and with the segment's button, and its detail on a
line under it, small and dimmed; the pane draws on every surface, so this is where a segment is
always visible. A press on the triangle opens the row's details, in the summary's small dim type,
then the mod's settings, if it has any, and **↑ Up** and **↓ Down**, which move the mod one place
(the first has no ↑, the last no ↓); one row is open at a time, so opening one closes any other and
the pane stays short. In a narrow pane the title wraps and the star and the switch keep their size.
On the desktop app a segment with card rows shows no detail there: opened, the row lists the card's
rows under the segment, in small type, labels dim in one column, each value once, rows of long
values such as an id a line apart, above the mod's details. A mod that publishes settings shows them
in its open row as pickers, below its details and above the move buttons, one per setting, its label
dim before it, the labels in one column; a pick runs the mod's own command, which stores the value.
A mod that lists `actions` has a dim **⋯** beside its segment's own button in the open row; a press
shows the actions as buttons under that row, in place, and a second press, running one, or opening,
closing or switching the card closes them. The band never draws them. The mobile app, which draws no
picker yet, shows the values as text. There each mod sits on a faint surface of its own, framed as
the theme draws it; the terminal parts the mods by space. Under the mods, **Theme** picks the theme
for every chat; a surface without a picker shows the active one as text. While the order differs
from the default, **Reset order** follows the mods and puts the default back; a move that brings the
default back hides it as well. A note that the theme and the order apply to every chat, and how the
switches of this chat reset, ends the pane, in the details' size and dim.

| Button | Effect |
| -------- | -------- |
| ○ Off / ● On | Switches the mod for this chat; the label shows its state |
| ☆ / ★ | Marks or unmarks the mod to start on in every new chat; ★ means marked |
| ▶ / ▼ | Shows or hides the mod's details, and on the desktop app its card rows |
| ↑ Up / ↓ Down | In an open row: moves the mod one place in the order of every chat |
| Setting picker | In an open row of a mod with settings: picks a value; the mod's own command stores it |
| Theme picker | Under the mods: picks the theme of the pane, the band and what mods draw themselves, for every chat |
| Reset order | Shown while the order differs from the default: puts AgentKit's default order back |

## Order

The band and the pane show the mods in one order, the same in every chat. Until a mod is moved it is
AgentKit's default: Usage, Keepwarm, Pause, CI, Session-ID, Showcase, Todo. A move is stored at
once, shared by every chat like the standard marks: a new chat starts with it, and a chat open
meanwhile shows it the next time its band or pane redraws. Whoever moves last wins. A mod the order
does not name, one from outside the default, comes last, sorted by title. A mod that is uninstalled
keeps its place in the stored order and takes it again once it is back.

## Theme

The theme sets how the pane and the band look: the colours of rings, icons and tone text on the
desktop app, the cards' frame and fill, the title's weight, when a card shows its summary, and the
pane's spacing. Mods hand tones, not colours, so a theme changes none of them. A mod that draws
colours of its own reads the picked theme's with `$.mods.theme()` (see
[Writing an AgentKit mod](../writing-a-mod.md)): the own bands of `ak-ci`, `ak-pause`, `ak-usage`
and `ak-keepwarm` take its tone text, the cards of the `ak-todo` pane its border colour and fill
(their corners and spacing stay).

| Theme | Look |
| -------- | -------- |
| `standard` | The default: rounded cards on a faint grey surface, bold titles, the summary always shown |
| `compact` | No cards: a hairline between the mods on the desktop app, less space, medium titles, a softer ring at rest; the summary only in an open row |

The choice is stored at once, shared by every chat like the order: a new chat starts with it, and a
chat open meanwhile shows it the next time its band or pane redraws. A stored name no theme has
draws `standard`. On the terminal the tones keep following the terminal's own theme, so a theme
there changes only the spacing, the title's weight and when the summary shows. Fonts, corner radius,
border width and shadows are not in a theme: the hooks API draws none of them, and the desktop app
rounds every border it draws, so `compact` parts the mods by a rule instead of square cards.

## Band

`ak-mods` owns one band above the prompt for all AgentKit mods. Each switched-on mod contributes one
short segment: a text, a tone, and at most one button in the band. The text may come in parts, each
in its own tone, so a label sits dim beside its value. On the desktop app a segment may draw in a
richer form: runs as the parts are, any of them a ring filled to a share, such as `◔ 42% 5h`. The
terminal draws the text. On the desktop app the text of a segment with a card is a plain button,
marked under the pointer as buttons are: a press opens the Mods pane with that mod's row open alone
and scrolled into view, where the card's rows show, or else its detail. A second press closes the
row and the pane. The band cuts off what a mod draws outside it, so no card floats above it. A
button runs the mod's slash command, so pressing it does what the command does. The band ends with a
`mods` button, hotkey `m`, that does what `/ak-mods` does: it opens the Mods pane, or closes it
while it is shown. No mod's button takes the hotkey `m` in the band. With no switched-on mod showing
a segment, there is no band and no button; `/ak-mods` still opens the pane.

The band stays quiet at rest. Colour marks only what needs attention: `ok` draws in the text colour,
`warn` in the theme's warning colour, `alert` in its error colour, `info` in its suggestion colour,
and `dim` dimmed. On the terminal the colours are theme keys, so they follow a light or a dark theme;
the desktop app paints no theme key on text, so there the text takes the theme's colours, each
picked to read on either appearance. A ring takes
the same tone in colours of its own, which follow the desktop app's light or dark appearance. Three
cells of space part the segments on the terminal, two on the desktop app, with no rule between them.
Digits draw at one width, so a figure that counts down does not shift. The `mods` button sits dimmed
at the right edge of the last row.

When the segments do not fit the width, the band degrades in steps:

1. All segments fit: one row.
2. They do not fit: every segment that has a compact form switches to it, the whole band together,
   and the band stays one row.
3. Compact, they still do not fit: two rows, never more, a little apart on the desktop app.
4. They still do not fit: the segments with the lowest priority drop out, of equal ones the last
   shown first, and the `mods` button counts them: `mods +2`. The others keep their places: the
   priority decides what drops, never where a segment draws.

A compact segment's button is its text on the desktop app, with no hotkey; the terminal leaves it
out, and the Mods pane keeps it. A segment without a compact form draws in full in every step.

The last row always keeps room for the button, and on the desktop app two cells more after it, so an
estimate a little short never pushes it against the band's edge. Each segment counts as wide as it
draws: on the terminal its text, on the desktop app its rich runs, a ring or an icon as three cells,
a character as 0.95 of a cell (a cell there is as wide as a character of the code font, the band's
text narrower), and a button on its text adds nothing there. Three cells part two segments on
either surface, more than any gap inside one, so what belongs to one segment reads as one.

The Mods pane then names the dropped mods in a dim line, `N mods do not fit the band: …`, so you can
switch some off. The pane counts with the band's width as it was last recorded: pressing the `mods`
button records the band's own width, and `/ak-mods` records the terminal's, less the five columns of
the band's `[-]`. Before either, the pane counts with its own width. The button's count and that line
are the only signals; there is no toast.

The band draws on the terminal and on the desktop app. Every row of the Mods pane also shows its
mod's current segment and button, so a mod's state and its action are reachable on every surface.

The pane, the band's `mods` button and the answers of `/ak-mods` follow Claude Code's `language`
setting, else `LC_ALL`, `LC_MESSAGES` or `LANG`: German or English. Each mod declares its title and
summary in that language at the start of the session.

## Session rules

- A new chat starts with the standard mods on and all others off.
- `/clear` returns to that starting set.
- A resumed chat gets its own switches back, at launch or with `/resume` in a running session,
  including after a `/clear` earlier in it.
- Standard marks are global, not per chat.
- Only AgentKit mods are listed: installed from `ak-marketplace` or loaded with `--plugin-dir`.
  The `ak-` name prefix decides only when the source is unknown.

## What off means

- The mod draws nothing, and its segment leaves the band.
- Its own slash command turns it on.
- Its model tools are registered once it is switched on. After a switch-off a tool stays
  registered but is deferred with a note that the mod is off, and answers a call that the mod is
  off in this chat.
- Its agent types are hidden.

Without `ak-mods`, a mod runs as on (fail-open) and draws its own single band instead of a
segment. The contract a mod follows is in
[Writing an AgentKit mod](../writing-a-mod.md).

## Tests

```bash
claude plugin test plugins/ak-mods
claude plugin test plugins/ak-mods/tests/fixture
```

The second command loads the fixture mod without `ak-mods` and proves it fails open.
