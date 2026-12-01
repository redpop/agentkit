# ak-skills

Shows which skills this session uses and how often, live in a pane. A mod: needs `ak-mods`, which
installs with it, switches the mod on or off per chat and draws the shared band.

Requires Claude Code 2.1.309 or later (hooks-module support).

## Install

```text
/plugin install ak-skills@ak-marketplace
```

## Use

- `/skill-log` opens or closes the pane, `/skill-log show` opens it.
- The pane lists every skill typed as `/name` or run by Claude through the Skill tool: how often,
  when last, and a mark on those the current prompt used. Skills a hook injects on its own and
  subagent preloads are not seen.
- The band shows nothing of the mod until you turn it on: **In the band** at the bottom of the
  pane, the setting in the Mods pane, or `/skill-log band on`. Then it shows the uses in all and the
  skill used last (`↯ 7 uses · demo`, on the desktop app with a line icon like the other mods'),
  before the first use a dim `↯ 0 uses`. The setting holds for later sessions.
- The log belongs to the conversation: `/clear` starts an empty one.

See [the mod docs](../../docs/mods/ak-skills/skills.md).

## Development

```bash
claude plugin validate plugins/ak-skills
claude plugin test plugins/ak-skills
```
