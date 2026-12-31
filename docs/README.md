# AgentKit Documentation

Reference documentation for all AgentKit components — skills, hooks, and mods.

## Overview

AgentKit provides 18 plugins with specialized skills, hooks, and mods for Claude Code.

| Category | Count | Description |
|----------|-------|-------------|
| [Skills](skills/) | 23 | Slash commands invoked by the user |
| [Hooks](hooks/) | 10 plugins | Automated actions on tool events |
| [Mods](mods/) | 8 plugins | Interface changes that the Mods pane switches on or off per chat |

## Plugins

| Plugin | Focus | Skills | Hooks |
|--------|-------|--------|-------|
| ak-git | Git workflow automation | 1 | — |
| ak-ci | CI mod (merge or pull request and its checks, on GitLab and GitHub) | — | hooks module |
| ak-js | JavaScript/Node tooling | 1 | — |
| ak-keepwarm | Keep-warm mod (prompt cache pings) | — | hooks module |
| ak-knowledge | Solution documentation | 3 | — |
| ak-meta | Discovery & release management | 3 | — |
| ak-naming | Product and brand name finding and screening | 1 | — |
| ak-mods | Mod switcher (Mods pane, shared band) | — | hooks module |
| ak-pause | Break mod (time without a break, water) | — | hooks module |
| ak-react | React/Next.js development | 1 | — |
| ak-review | Code quality assurance | 10 | yes |
| ak-security | Security checklist for React and Next.js apps | 1 | — |
| ak-session-id | Session-id mod (copy the id) | — | hooks module |
| ak-showcase | Showcase mod (style guide pane) | — | hooks module |
| ak-skills | Skills mod (skills used in the session) | — | hooks module |
| ak-todo | Todo mod (session tasks and notes) | — | hooks module |
| ak-usage | Usage mod (context and 5-hour limit) | — | hooks module |
| ak-writing | Prose quality, AI-slop removal, clear German technical docs | 2 | — |
