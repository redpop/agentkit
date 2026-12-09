# Notification Hooks

> macOS notification hooks: sound when a reply is done, sound on permission prompt, banner on idle.

## Overview

Provides audible and visual notifications for Claude Code events on macOS. Plays a sound when
Claude finishes a reply and a different sound when Claude requests permission (so you hear both
even if you are not watching), and displays a macOS notification banner when Claude is idle waiting
for input.

## Hooks

### Done Sound

- **Trigger:** `Stop` event, when Claude finishes a reply
- **Action:** Plays the system Tink sound at 40% volume via `afplay`
- **Requirements:** macOS with `/System/Library/Sounds/Tink.aiff` (built-in)

### Permission Prompt Sound

- **Trigger:** `Notification` event with `permission_prompt` matcher
- **Action:** Plays the system Glass sound at 40% volume via `afplay`
- **Requirements:** macOS with `/System/Library/Sounds/Glass.aiff` (built-in)

### Idle Prompt Banner

- **Trigger:** `Notification` event with `idle_prompt` matcher
- **Action:** Displays a macOS notification banner ("Claude is waiting for your input", title
  "Claude Code") via `osascript`
- **Requirements:** macOS with notification permissions for the terminal app

## Configuration

Defined in `plugins/ak-notifications/hooks/hooks.json`. Installed automatically when the
ak-notifications plugin is added.

## Best Practices

- Ensure your terminal app has macOS notification permissions (System Settings > Notifications)
- Adjust volume in the `afplay -v` parameter (0.0 to 1.0) if the sound is too loud or quiet
- All three hooks run `afplay` and `osascript` in the background and always exit 0, so Claude Code
  does not wait for the sound to finish
- These hooks are macOS-only. Without `afplay` or `osascript` (Linux, Windows, CI) they do nothing
  and report no error
- This plugin behaves like `done-sound` from another marketplace: the same sounds on the same
  events. Enable only one of them, or every event plays twice
