# Hooks

Hooks are automated actions triggered by Claude Code tool events. They run shell scripts or prompt-based logic in response to specific tool uses, or, for `ak-mods`, a TSX hooks module that runs inside Claude Code.

## All Hooks

| Hook Group | Plugin | Trigger | Description |
|------------|--------|---------|-------------|
| [Notification Hooks](ak-notifications/notification-hooks.md) | ak-notifications | Reply finished, Permission/Idle prompts | Sound alerts and desktop notifications |
| [Mod switcher](../mods/ak-mods/switcher.md) | ak-mods | Session start/end, commands, rendering | Hooks module (TSX) behind the Mods pane and the shared band |
| [CI](../mods/ak-ci/ci.md) | ak-ci | Session start/end, prompts, turn completion, Bash calls, commands, rendering | Hooks module (TSX) that shows the merge or pull request and its pipeline or checks |
| [Keep warm](../mods/ak-keepwarm/keepwarm.md) | ak-keepwarm | Turn steps, commands, rendering | Hooks module (TSX) that pings the prompt cache |
| [Break](../mods/ak-pause/pause.md) | ak-pause | Session start/end, prompts, typing, turn start/completion, commands, rendering | Hooks module (TSX) that shows the time worked without a break |
| [Session id](../mods/ak-session-id/session-id.md) | ak-session-id | Session start/end, commands, rendering | Hooks module (TSX) that copies the session id |
| [Showcase](../mods/ak-showcase/showcase.md) | ak-showcase | Session start/end, commands, rendering | Hooks module (TSX) that draws a style guide pane |
| [Skills](../mods/ak-skills/skills.md) | ak-skills | Session start/end, prompts, turns, Skill tool calls, commands, rendering | Hooks module (TSX) that counts the skills a session uses |
| [Todo](../mods/ak-todo/todo.md) | ak-todo | Session start/end, prompts, turn completion, its tool, commands, rendering | Hooks module (TSX) that keeps the session's tasks and notes |
| [Usage](../mods/ak-usage/usage.md) | ak-usage | Session start/end, turn completion, rendering | Hooks module (TSX) that shows the context fill and the rate limits |
| [Validation Hooks](ak-review/validation-hooks.md) | ak-review | After Write/Edit | Markdown, JSON, shell validation |
