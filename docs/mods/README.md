# Mods

A mod is a plugin whose hooks module changes Claude Code's own interface: a segment in the band
above the prompt, a pane, a status entry, a slash command, a model tool. The `ak-mods` plugin lists
the AgentKit mods in a pane, switches each on or off per chat, and draws the one band they share.

Requires Claude Code 2.1.309 or later (hooks-module support).

## AgentKit mods

| Mod | Plugin | Purpose |
|-----|--------|---------|
| [Mod switcher](ak-mods/switcher.md) | ak-mods | The Mods pane: ○ Off / ● On, ☆ / ★ Standard, a triangle for details and ↑ / ↓ to reorder per mod; a theme for the pane, the band and what mods draw themselves; the shared band |
| [CI](ak-ci/ci.md) | ak-ci | Shows the merge or pull request (GitLab, GitHub) of the current branch and of branches the chat pushed from other worktrees, and how far its pipeline or checks are |
| [Keep warm](ak-keepwarm/keepwarm.md) | ak-keepwarm | Keeps the prompt cache warm, so the next reply after a pause stays fast and cheap |
| [Break](ak-pause/pause.md) | ak-pause | Shows how long you have worked without a break, with water and late hints |
| [Session id](ak-session-id/session-id.md) | ak-session-id | Copies this session's id, so you can name it to another session |
| [Showcase](ak-showcase/showcase.md) | ak-showcase | A style guide in a pane: every element, prop and variant a mod can draw, with dummy controls |
| [Skills](ak-skills/skills.md) | ak-skills | Shows which skills this session uses and how often, live in a pane |
| [Todo](ak-todo/todo.md) | ak-todo | Tasks and notes for one session that you and Claude both keep, without interrupting Claude |
| [Usage](ak-usage/usage.md) | ak-usage | Shows the context fill and the 5-hour limit as one compact segment |

## Writing a mod

[Writing an AgentKit mod](writing-a-mod.md) holds the contract and the recipe every mod follows so
the pane can switch it.
