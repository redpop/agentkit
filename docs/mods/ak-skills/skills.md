# Skills (`ak-skills`)

Shows which skills this session uses and how often, live in a pane.

Requires Claude Code 2.1.309 or later (hooks-module support). Switched per chat in the
[Mods pane](../ak-mods/switcher.md).

## In short

- **Counted** is every skill typed as `/name` and every skill Claude runs through the Skill tool,
  in the main conversation or a subagent. A Skill call that fails or is refused does not count.
- **A typed skill** is recognised by its slash command: kept from the prompt it enters with until
  that prompt's turn starts. Built-in commands, this mod's own `/skill-log` and commands the
  typeahead does not list never count, and a command that starts no turn (a mod's, such as `/todo`)
  is dropped by the next prompt.
- **The log belongs to the conversation.** `/clear` and a resume to another conversation start an
  empty one. It is kept in the session's state only, so it is gone when the session ends.

## The pane

`/skill-log` opens or closes it; the segment's button in the Mods pane opens it too.

- **Used:** one line per skill, the one used last on top: its name without the plugin, dim after it
  where it comes from (the plugin, from `plugin:skill` or the command list, else the command's
  source, such as `user`), and at the right edge how often it was used (`×3`) and when last.
- The skills the current prompt used are bold and carry a dot (●), which a line under the list
  explains while one is marked. The mark follows the main conversation's turns: a slash command
  that starts no turn, such as `/skill-log`, leaves it alone, and the next turn without a skill
  clears it.
- The figures never shrink. A plugin too long for the room is cut with an ellipsis, and in a very
  narrow pane (under 30 columns) it moves to a second line under the name, so it always shows.
- **In the band** at the bottom, as the Mods pane lays out a setting: its value (`on`/`off`) to
  press puts the mod in the band or takes it out.

## Band

Off by default: the segment lives in the Mods pane only (`isPaneOnly`), where its card sums up the
log (`3 skills · 7 uses`) and holds the **Skills** button and the **In the band** setting. Turned
on, the band shows the uses in all and then the skill used last, without its plugin:
`↯ 7 uses · demo` for `my-plugin:demo`, short of room `↯7`.
On the desktop app a line icon from ak-mods' set (`zap`) stands for the `↯`, drawn like the other
mods' icons. Below it the Mods pane shows what the band leaves out: the number of skills
and the time of the last use (`3 skills · last 15:25`).
Before the first use the band reads `↯ 0 uses` in the same shape, dim, and the Mods pane
`No skills yet` below it.
The setting is kept across sessions.

Without `ak-mods` (or when it refuses the mod, or a publish fails) the mod draws the same text in a
band of its own, and only when the setting is on.

## Commands

| Command | What it does |
| ------- | ------------ |
| `/skill-log` | Opens the pane, or closes it when it is open |
| `/skill-log show` | Opens the pane and brings it forward |
| `/skill-log band on` / `off` | Puts the mod in the band or takes it out, for this and later sessions |

The command turns the mod on when it is off in the chat.

## Limits

- **Not seen:** skills preloaded into a subagent, and skills a settings hook injects on its own
  (such as one a plugin loads at the session start). The engine's `skill.prompt` and
  `prompt.attachment` events would carry both, but where Claude Code's built-in guard
  `cc-plugin-sec-default` loads (a machine with managed settings, or a Team or Enterprise login) it
  passes a user-installed mod's hooks on both events by. The mod therefore counts from `tool.call`
  on `Skill` and from `prompt.submit`, which every installation delivers.
- A prompt-type slash command that starts a turn counts as a skill, as the command list does not
  tell the two apart.
