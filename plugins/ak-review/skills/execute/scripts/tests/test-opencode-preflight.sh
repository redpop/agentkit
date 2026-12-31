#!/bin/bash
# Drives opencode-preflight.sh against fake `opencode` on PATH.
#
# Contract: on PATH and not provably V2 -> exit 0. Missing from PATH, or a version of
# 2 or higher -> exit 1 with the fix on stderr. No authentication check (see opencode-preflight.sh
# for why that decision was reversed).
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPT="$DIR/../opencode-preflight.sh"
# Resolve bash NOW: a `PATH=... bash` invocation uses the modified PATH to find bash
# itself, so emptying PATH inline makes the shell unfindable (exit 127) and the script
# under test never runs. Only case 1 replaces PATH wholesale, so BASH_BIN was resolved
# before the replacement.
BASH_BIN="$(command -v bash)"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/bin"

fail() { echo "FAIL: $1"; exit 1; }

write_fake() {
  cat > "$WORK/bin/opencode" <<FAKE
#!/bin/bash
printf '%s\n' "$1"
FAKE
  chmod +x "$WORK/bin/opencode"
}

# Case 1: not installed -> exit 1, message names the tool and how to fix it.
# $WORK/empty is intentionally not created; a nonexistent PATH entry is silently skipped.
set +e
ERRTXT=$(PATH="$WORK/empty" "$BASH_BIN" "$SCRIPT" 2>&1 >/dev/null)
CODE=$?
set -e
[ "$CODE" -eq 1 ] || fail "case 1: a missing binary must exit 1, got $CODE"
echo "$ERRTXT" | grep -qi "not found\|not installed" || fail "case 1: message should say it is missing"

# Case 2: installed tool, arbitrary output -> exit 0.
# The version check may block only on a version it can read. Emit decorated garbage to
# verify that an unreadable answer passes instead of being taken for a "no".
ESC=$(printf '\033')
DECORATED_GARBAGE="${ESC}[?25l${ESC}[1m${ESC}[0m${ESC}[90mstrange stuff${ESC}[0m"
write_fake "$DECORATED_GARBAGE"
set +e
ERRTXT=$(PATH="$WORK/bin:$PATH" bash "$SCRIPT" 2>&1 >/dev/null)
CODE=$?
set -e
[ "$CODE" -eq 0 ] || fail "case 2: a version that cannot be read must not block, got $CODE"
[ -z "$ERRTXT" ] || fail "case 2: preflight should not emit stderr for an installed tool"

# Case 3: V1 as it really prints its version -> exit 0, silent.
write_fake "1.19.6"
ERRTXT=$(PATH="$WORK/bin:$PATH" bash "$SCRIPT" 2>&1 >/dev/null) || fail "case 3: V1 must pass"
[ -z "$ERRTXT" ] || fail "case 3: V1 must not produce a message"

# Case 4: V2 installs the same command, but the adapter's flags do not exist there, so
# it is refused before any work is done. First the format 2.7.0 really prints, then the
# bare form, in case it returns to that.
for v in "opencode v2.7.0" "2.7.0"; do
  write_fake "$v"
  set +e
  ERRTXT=$(PATH="$WORK/bin:$PATH" bash "$SCRIPT" 2>&1 >/dev/null)
  CODE=$?
  set -e
  [ "$CODE" -eq 1 ] || fail "case 4: '$v' must exit 1, got $CODE"
  grep -q "opencode-ai" <<< "$ERRTXT" || fail "case 4: the message must name the package that works"
  grep -q -- "--tool" <<< "$ERRTXT" || fail "case 4: the message must mention the escape hatch"
done

# Case 5: the same answers under zsh, where it is installed.
if command -v zsh > /dev/null 2>&1; then
  write_fake "1.19.6"
  PATH="$WORK/bin:$PATH" zsh "$SCRIPT" > /dev/null 2>&1 || fail "case 5: V1 must pass under zsh"
  write_fake "2.7.0"
  ERRTXT=$(PATH="$WORK/bin:$PATH" zsh "$SCRIPT" 2>&1 >/dev/null) && fail "case 5: V2 must be refused under zsh"
  grep -q "OpenCode V2" <<< "$ERRTXT" || fail "case 5: the message must name the version"
fi

echo "PASS: test-opencode-preflight.sh"
