#!/bin/bash
# Is this adapter ready to run a review?
#
# Checks: Is `opencode` on PATH, and is it V1?
#
# The version matters because OpenCode V2 (npm: @opencode/cli) installs a command
# of the same name that this adapter cannot drive. Measured on 2.7.0: it rejects
# `--log-level DEBUG`, has no `--variant`, and renames the tools the extractors
# look for. V1 (npm: opencode-ai) prints `1.19.6`, V2 prints `opencode v2.7.0`.
# Only a version that reads as 2 or higher blocks. Output that carries no version
# passes: being unable to answer the question is not answering it with "no".
#
# Does NOT check: Whether opencode is authenticated. An unauthenticated opencode fails
# instantly and legibly ("no credentials" message from the tool itself), and the cost of
# that failure is exactly zero. Our goal was to make that message marginally nicer, but the
# auth check itself proved worse: it parses human-readable TUI output to make a gating
# decision, and that output is an implementation detail of an actively developed tool,
# not a contract.
#
# What happened: three rounds of attempted pattern fixes (narrow CSI, full ECMA-48,
# then wider still) each fixed one escape class but exposed another — OSC sequences,
# single-char escapes, etc. The failure mode was the same every time: an unrecognised
# escape survives stripping, sits between digits of a multi-digit credential count,
# and the leftover byte matches the zero-credentials pattern. Result: a correctly
# authenticated user is hard-blocked by a false claim, diagnosable only by reading
# this script. That is the opposite of the failure it existed to prevent.
#
# Parsing is unbounded — there is no finite list of escape classes to enumerate.
# The only escape from the whack-a-mole is to not play: remove the auth check entirely.
#
# Exit 0 = installed, and not provably V2.
# Exit 1 = not found on PATH, or V2, with the fix on stderr.
#
set -euo pipefail

if ! command -v opencode > /dev/null 2>&1; then
  echo "opencode-preflight.sh: \`opencode\` not found on PATH." >&2
  echo "Install OpenCode V1 (\`npm install -g opencode-ai\`), or point /ak-review:execute at a different tool with --tool." >&2
  exit 1
fi

# stdin is redirected because opencode can wait on an inherited one, see
# opencode-adapter.sh.
VERSION=$(opencode --version < /dev/null 2> /dev/null || true)
# sed, not `=~`: zsh does not fill BASH_REMATCH.
MAJOR=$(printf '%s\n' "$VERSION" | sed -nE '1s/^(opencode[[:space:]]+)?v?([0-9]+)\.[0-9]+\.[0-9]+.*/\2/p')
if [ -n "$MAJOR" ] && [ "$MAJOR" -ge 2 ]; then
  echo "opencode-preflight.sh: found OpenCode V${MAJOR} (${VERSION}), but this adapter supports V1 only." >&2
  echo "Put OpenCode V1 (npm package opencode-ai, version 1.x) first on PATH, or point /ak-review:execute at a different tool with --tool." >&2
  exit 1
fi
