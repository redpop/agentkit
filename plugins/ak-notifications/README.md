# ak-notifications

Platform-specific notification hooks for Claude Code (macOS).

## Hooks

| Hook | Trigger | Action |
|------|---------|--------|
| Done sound | Reply finished (`Stop`) | Plays Tink.aiff sound |
| Sound alert | Permission prompt | Plays Glass.aiff sound |
| Desktop banner | Idle prompt | Shows macOS notification |

## Requirements

- macOS (uses `afplay` and `osascript`). Without them the hooks do nothing and report no error.

## Conflicts

This plugin behaves like `done-sound` from another marketplace: the same sounds on the same events.
Enable only one of them, or every event plays twice.

## Installation

/plugin install ak-notifications@ak-marketplace
