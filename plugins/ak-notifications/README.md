# ak-notifications

Platform-specific notification hooks for Claude Code (macOS).

## Hooks

| Hook | Trigger | Action |
|------|---------|--------|
| Sound alert | Permission prompt | Plays Tink.aiff sound |
| Desktop banner | Idle prompt | Shows macOS notification |

## Requirements

- macOS (uses `afplay` and `osascript`). Without them the hooks do nothing and report no error.

## Conflicts

Do not enable this plugin together with `done-sound` from another marketplace: both play a sound on
a permission prompt, so you hear two. Enable only one of them.

## Installation

/plugin install ak-notifications@ak-marketplace
