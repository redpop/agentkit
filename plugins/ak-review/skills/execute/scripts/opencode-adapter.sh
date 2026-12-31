#!/bin/bash
set -euo pipefail

if [ $# -lt 3 ] || [ $# -gt 4 ]; then
  echo "Usage: opencode-adapter.sh <prompt-file> <model> [effort] <raw-output-file>" >&2
  exit 1
fi

PROMPT_FILE="$1"
MODEL="$2"

if [ $# -eq 4 ]; then
  EFFORT="$3"
  RAW_OUTPUT_FILE="$4"
else
  EFFORT=""
  RAW_OUTPUT_FILE="$3"
fi

if [ ! -f "$PROMPT_FILE" ]; then
  echo "opencode-adapter.sh: prompt file not found: $PROMPT_FILE" >&2
  exit 1
fi

PROMPT_TEXT="$(cat "$PROMPT_FILE")"

# opencode can hang: the process sits near 0% CPU and emits no further events,
# indefinitely. Measured twice at over an hour, once at over two. SKILL.md has
# always specified a 20-minute ceiling, but as an instruction to the CALLING
# agent — and that is exactly the guarantee that breaks in an unattended run,
# where a harness may background the call and take the timer with it. Observed:
# a hung run went 83 minutes before a human asked about it.
#
# So the ceiling is enforced here instead, where it cannot be lost. A killed run
# is not a lost run: the JSON stream is written by the OS as the run goes, so the
# salvage path in SKILL.md Phase 3 recovers every finished sub-agent's findings
# from what is already on disk.
TIMEOUT_SECS="${AK_REVIEW_TIMEOUT_SECS:-1200}"
TIMEOUT_MARKER="${RAW_OUTPUT_FILE}.timed-out"
rm -f "$TIMEOUT_MARKER"

# There is a SECOND failure mode, and it is not a slow run: opencode can produce
# zero bytes and never return. First seen 2026-08-22 on 1.18.21, across every
# model, provider, prompt shape and working directory, including an empty one.
#
# What localises it is opencode's OWN log (~/.local/share/opencode/log/opencode.log),
# not the stream. A healthy run logs:
#
#   message=init
#   message=created id=ses_...      <- session created
#   message=loop ... step=0
#   message=stream providerID=...   <- model called
#
# A stalled run logs `init` and then nothing, ever, so the model is never reached.
#
# INHERITED STDIN IS A PROVEN CAUSE. `opencode run` waits on a stdin that never
# reaches end-of-file, which is what a harness passes to the commands it starts.
# Measured 2026-12-31 on 1.19.6 with a local model: an open pipe and a harness's
# own stdin stalled with exactly the log above, every time; the same command with
# /dev/null finished. This adapter used to pass its stdin on, and
# `run_with_watchdog` now redirects it. Never remove that redirection.
#
# It is a proven cause, not THE explanation for every stall seen before: one of
# them came with `opencode serve` failing on "database is locked", and nobody
# recorded what stdin was at the time. So the startup probe and the retries below
# stay, for whatever else can keep a run from starting.
#
# What the adapter can do is fail honestly and fast. Burning the full 20-minute
# ceiling on a run that has emitted nothing wastes the caller's time and tells
# them the wrong thing.
#
# An empty stream does NOT prove a stall, though — that inference cost a wrong
# verdict once already. A tool that refuses before its first token also writes
# nothing here, and it needs the opposite advice. stderr is consulted first for
# exactly that case; see the refusal check in the attempt loop below.
STARTUP_GRACE_SECS="${AK_REVIEW_STARTUP_GRACE_SECS:-90}"
NEVER_STARTED_MARKER="${RAW_OUTPUT_FILE}.never-started"
rm -f "$NEVER_STARTED_MARKER"

# GNU `timeout` is not on a stock macOS, so the watchdog is plain bash. It marks
# the file BEFORE signalling, so the wait below can tell a timeout kill from the
# tool's own non-zero exit — the exit status alone cannot ($? is 143 either way
# if the tool happens to die on SIGTERM).
#
# `set -m` is the load-bearing line. opencode is not one process: a real run
# spawns several, and signalling only the direct child leaves the rest alive —
# measured on the hung run this was written for, where the survivors had to be
# cleared with `pkill`. Job control puts the child in its own process group, so
# `kill -- -PID` reaches the whole tree. Without it the watchdog fires, the
# adapter returns, and the tool keeps running.
run_with_watchdog() {
  local had_monitor=0
  case "$-" in *m*) had_monitor=1 ;; esac
  set -m
  "$@" < /dev/null > "$RAW_OUTPUT_FILE" 2> "$STDERR_FILE" &
  local cmd_pid=$!

  # The watchdog is started while `set -m` is still in effect so it gets its own
  # process group, and is torn down by group below. The earlier version killed
  # only the subshell pid, which reaped the subshell but NOT the `sleep` it was
  # blocked in: that survived as an orphan holding whatever stdout it inherited.
  # Measured while building the codex adapter from this code: every completed run
  # left a `sleep 1200` behind, and because those orphans keep the caller's pipe
  # open, a caller reading this adapter's output through a pipe never sees EOF
  # and hangs for the full 20 minutes.
  #
  # The /dev/null redirection is the second half of the fix: no watchdog process
  # holds a descriptor on the caller's stdout at all, so even an orphan escaping
  # the group kill cannot wedge a pipe.
  (
    sleep "$TIMEOUT_SECS"
    touch "$TIMEOUT_MARKER"
    kill -TERM -- "-$cmd_pid" 2> /dev/null || kill -TERM "$cmd_pid" 2> /dev/null
    sleep 10
    kill -KILL -- "-$cmd_pid" 2> /dev/null || kill -KILL "$cmd_pid" 2> /dev/null
  ) < /dev/null > /dev/null 2>&1 &
  local watchdog_pid=$!

  # The startup probe. Same process-group discipline as the ceiling watchdog
  # above, for the same reason. It checks ONE thing: did the run emit any bytes
  # at all within the grace period? An empty stream at that point means opencode
  # never got past session creation, so waiting out the remaining ceiling can
  # only waste time — there is no partial result accumulating.
  #
  # `-s` on the raw output file is the whole test, and it is deliberately not a
  # check for well-formed JSON: any byte proves the run started, and parsing
  # here would just be a second thing that can be wrong.
  #
  # The converse does not hold: no byte does NOT prove it never started, only
  # that nothing came out. Which of the two it was is decided after the attempt,
  # where stderr can be read as well.
  (
    sleep "$STARTUP_GRACE_SECS"
    if [ ! -s "$RAW_OUTPUT_FILE" ]; then
      touch "$NEVER_STARTED_MARKER"
      kill -TERM -- "-$cmd_pid" 2> /dev/null || kill -TERM "$cmd_pid" 2> /dev/null
      sleep 5
      kill -KILL -- "-$cmd_pid" 2> /dev/null || kill -KILL "$cmd_pid" 2> /dev/null
    fi
  ) < /dev/null > /dev/null 2>&1 &
  local startup_pid=$!

  [ "$had_monitor" -eq 1 ] || set +m

  local code=0
  wait "$cmd_pid" || code=$?

  kill -TERM -- "-$watchdog_pid" 2> /dev/null || kill -TERM "$watchdog_pid" 2> /dev/null
  wait "$watchdog_pid" 2> /dev/null || true
  kill -TERM -- "-$startup_pid" 2> /dev/null || kill -TERM "$startup_pid" 2> /dev/null
  wait "$startup_pid" 2> /dev/null || true

  return "$code"
}

# opencode reports denied permissions on stderr ("permission requested: ...;
# auto-rejecting") and keeps going, so a run that could not read the repo still
# exits 0 with a plausible-looking but uninformed JSON stream. Capture stderr
# next to the stream, or an unattended run's real failure reason is lost.
STDERR_FILE="${RAW_OUTPUT_FILE}.stderr"

# `set -e` would abort before the exit code could be captured and the warning
# emitted, so the invocation is deliberately guarded here instead.
#
# `--print-logs --log-level DEBUG` is not noise: without them stderr is EMPTY on
# a stall, which reads as "nothing went wrong" when in fact nothing happened. These flags
# are the only thing that produced any diagnostic at all while investigating the
# zero-byte stall, and they cost nothing on a healthy run. The output lands in
# the stderr sidecar, never in the JSON stream, so the extractors are unaffected.
#
# A startup stall that is not down to stdin (see above) was observed to come in
# windows of minutes and then clear, so retrying is the one response that
# actually recovers the run instead of merely reporting it well.
#
# Retried ONLY on 125. Not on 124: that run holds partial output which is the
# whole reason 124 is salvageable, and a retry would overwrite it. Not on any
# other non-zero exit either: a bad model or missing credentials fails
# identically every time, so retrying just burns the wait before the same error.
STARTUP_RETRIES="${AK_REVIEW_STARTUP_RETRIES:-2}"
RETRY_WAIT_SECS="${AK_REVIEW_RETRY_WAIT_SECS:-60}"
ATTEMPT=0

# Validated up front, because the alternative is worse than it looks: a
# non-numeric value reaches `sleep` (or the watchdog's) mid-run, fails under
# `set -e`, and aborts the adapter at a point where none of the diagnostics
# below have run — so the caller gets a bare non-zero exit and no reason.
for _var in AK_REVIEW_TIMEOUT_SECS AK_REVIEW_STARTUP_GRACE_SECS \
  AK_REVIEW_STARTUP_RETRIES AK_REVIEW_RETRY_WAIT_SECS; do
  _val="$(eval "printf '%s' \"\${${_var}:-}\"")"
  if [ -n "$_val" ] && ! printf '%s' "$_val" | grep -Eq '^[0-9]+$'; then
    echo "opencode-adapter.sh: ${_var} must be a non-negative integer (got: ${_val})" >&2
    exit 1
  fi
done

# A startup grace at or above the ceiling makes the two watchdogs race, and the
# loser's marker still gets written — which is how a genuine timeout could be
# reported as a startup stall. Ordering them is cheaper than disambiguating
# them afterwards.
if [ "$STARTUP_GRACE_SECS" -ge "$TIMEOUT_SECS" ]; then
  echo "opencode-adapter.sh: AK_REVIEW_STARTUP_GRACE_SECS (${STARTUP_GRACE_SECS}) must be below AK_REVIEW_TIMEOUT_SECS (${TIMEOUT_SECS}); the startup probe has to fire first to be meaningful." >&2
  exit 1
fi

# The external agent must not change the repository, and opencode does not see to
# that by itself: its default is `allow` for edits and for bash. Measured on a
# default install, an agent told to report only created a file, exit 0, no warning.
#
# Everything is denied except reading, searching, sub-agents and four git
# subcommands. The rules are evaluated in order and the LAST match wins:
#   - `git diff *` with the space, because `git diff*` also covers
#     `git difftool -x <command>`. The pattern matches a bare `git diff` too.
#   - `*--ou*` denies `--output`, which writes a file, and its abbreviations.
#   - `*>*` denies a redirection.
#   - `external_directory` stays on `ask`: a run without a terminal rejects that
#     automatically AND says so on stderr, which the warning further down reads.
#
# OPENCODE_PERMISSION alone does not enforce this, because opencode MERGES it into
# the configured permissions. Measured on 1.19.6: a user's own `"touch *": "allow"`
# survived, and so did everything under `agent.build.permission`. An agent the
# configuration has never heard of has nothing to merge with, so the review runs as
# one, and may start only a sub-agent restricted the same way, which cannot start
# further ones. The name is random so that a config file in the reviewed repository
# cannot address it. The variable is set as well: if opencode does not find the
# agent it falls back to its default one, and this is then what still applies.
#
# THIS IS A GUARD, NOT A SANDBOX. opencode checks the commands it parses out of a
# line, as they are spelled, and nothing else in it. Measured on 1.19.6: a bare
# `> file`, `(git diff) > file` and `git diff --o""utput=file` still write, and
# `export GIT_EXTERNAL_DIFF=<command>` ahead of `git diff` still runs that command.
# Patterns cannot close that; denying bash outright would, but then the agent
# cannot read a diff, which the delegate prompt asks it to do. Only the codex
# adapter has a sandbox; use it on code you do not trust.
AGENT="ak-review-$$-${RANDOM}${RANDOM}"
OPENCODE_PERMISSION=$(jq -cn --arg worker "${AGENT}-worker" '{
  "*": "deny",
  read: {"*": "allow", "*.env": "deny", "*.env.*": "deny", "*.env.example": "allow"},
  glob: "allow", grep: "allow", list: "allow", todowrite: "allow",
  external_directory: "ask",
  edit: "deny", webfetch: "deny",
  bash: {"*": "deny",
    "git diff *": "allow", "git log *": "allow", "git show *": "allow", "git status *": "allow",
    "*--ou*": "deny", "*>*": "deny"},
  task: {"*": "deny", ($worker): "allow"}
}')

# A value the user already has in OPENCODE_CONFIG_CONTENT is kept: it may be where
# their provider is configured.
[ -n "${OPENCODE_CONFIG_CONTENT:-}" ] || OPENCODE_CONFIG_CONTENT='{}'
if ! OPENCODE_CONFIG_CONTENT=$(printf '%s' "$OPENCODE_CONFIG_CONTENT" \
  | jq -ce --arg agent "$AGENT" --argjson permission "$OPENCODE_PERMISSION" '
    .agent[$agent] = {mode: "primary", permission: $permission}
    | .agent[$agent + "-worker"] = {mode: "subagent",
        permission: ($permission + {task: "deny"}),
        description: "Reviews one dimension of the change and reports its findings. Read-only."}' 2> /dev/null); then
  echo "opencode-adapter.sh: OPENCODE_CONFIG_CONTENT is set but is not a plain JSON object, so the read-only agent cannot be added to it." >&2
  exit 1
fi
export OPENCODE_PERMISSION OPENCODE_CONFIG_CONTENT

while :; do
  ATTEMPT=$((ATTEMPT + 1))
  rm -f "$NEVER_STARTED_MARKER" "$TIMEOUT_MARKER"

  # `set -e` would abort before the exit code could be captured and the warning
  # emitted, so the invocation is deliberately guarded here instead.
  set +e
  if [ -n "$EFFORT" ]; then
    run_with_watchdog opencode run "$PROMPT_TEXT" --agent "$AGENT" --model "$MODEL" --variant "$EFFORT" \
      --format json --print-logs --log-level DEBUG
  else
    run_with_watchdog opencode run "$PROMPT_TEXT" --agent "$AGENT" --model "$MODEL" \
      --format json --print-logs --log-level DEBUG
  fi
  EXIT_CODE=$?
  set -e

  # A refusal the tool reported ONLY on stderr. Neither of the other two checks
  # can see it: the startup probe looks at stdout alone, and the 126 detection
  # below parses the JSON stream, of which there is none.
  #
  # Measured 2026-09-18: opencode-go answered a review with HTTP 429
  # `Account.GoUsageLimit` after 74 ms and a `retry-after` of 9541 s, kept the
  # process alive without writing a byte to stdout, and this adapter called it a
  # transient startup stall — telling the caller to come back soon, against a
  # wall that stood for two and a half hours, after burning two retries on it.
  # 125 and 126 exist precisely because they need opposite advice; that run got
  # the opposite one.
  #
  # Consulted ONLY while the stream is empty, so it can never outrank 124 or the
  # stdout-based 126 — with a stream present those are the better evidence.
  #
  # The pattern has to be narrow, and NOT because stderr is quiet: with
  # `--print-logs --log-level DEBUG` (set below, deliberately) a stalled run
  # writes plenty here. It is ordinary log traffic, and a loose pattern reads a
  # refusal into it — a bare `429` alone matches timestamps (`…:41.429Z`) and
  # durations (`+15429ms`), which would turn every stall into a false refusal and
  # invert this fix. Each alternative below therefore carries refusal wording or a
  # structured status field. Checked against this machine's own logs: 56 bare
  # `429` substrings, of which the pattern matches none, and 13 real refusals, all
  # of which it matches.
  #
  # Known limit: opencode also calls a small model for the session title before
  # the review streams, so a refusal aimed at THAT call is indistinguishable here.
  # Both are usually the same account-wide quota, so the advice holds either way.
  REFUSAL_PATTERN='usage limit|quota exceeded|insufficient balance|rate limit|ratelimit|too many requests|GoUsageLimit|statusCode=429|statusCode": *429|HTTP 429'
  REFUSAL_STDERR=""
  if [ ! -s "$RAW_OUTPUT_FILE" ] && [ -s "$STDERR_FILE" ]; then
    # Matched from the keyword rather than the start of the line: these lines are
    # long, and truncating from column 1 cuts the payload off before the reason.
    REFUSAL_STDERR=$(grep -Eio -m1 "(${REFUSAL_PATTERN}).{0,200}" "$STDERR_FILE" 2> /dev/null \
      | head -1 || true)
  fi

  # Not retried, and that is the point: a refusal fails identically every time.
  [ -z "$REFUSAL_STDERR" ] || break

  # Retry only a CONFIRMED empty stall. The marker alone is not enough: output
  # can land between the probe's empty check and the process actually dying
  # (a tool flushing on SIGTERM does exactly this), and the next attempt's `>`
  # redirection would truncate it. Worse, the run would then end as 125 with a
  # non-empty file — the opposite of what 125 promises the caller.
  [ -f "$NEVER_STARTED_MARKER" ] && [ ! -s "$RAW_OUTPUT_FILE" ] || break
  [ "$ATTEMPT" -le "$STARTUP_RETRIES" ] || break

  echo "opencode-adapter.sh: attempt ${ATTEMPT} stalled at startup (no output in ${STARTUP_GRACE_SECS}s); retrying in ${RETRY_WAIT_SECS}s." >&2
  sleep "$RETRY_WAIT_SECS"
done

# 124 is GNU timeout's convention, reused so a caller can branch on it without
# parsing text. Reported before the stderr dump below, because on a timeout the
# stderr file is usually empty and silence would read as "nothing happened".
#
# A stderr-reported refusal is checked FIRST, ahead of the never-started case:
# both leave an empty stream, so the heuristic would otherwise claim the exit
# code and hand back the opposite advice. A reason the tool actually stated
# outranks a conclusion drawn from silence.
#
# The never-started case is checked next and reported as 125, not 124. Both are
# "it did not finish", but they need opposite advice: 124 has a partial stream
# worth salvaging, 125 has an empty file and nothing to recover. Telling the
# reader to run the salvage path on an empty stream sends them after output that
# cannot exist, which is how a whole day went into this.
# `$REFUSAL_STDERR` is only ever set while the raw file is empty, so this branch
# cannot claim a run that produced output.
if [ -n "$REFUSAL_STDERR" ]; then
  rm -f "$NEVER_STARTED_MARKER" "$TIMEOUT_MARKER"
  EXIT_CODE=126
  echo "opencode-adapter.sh: TOOL REFUSED before producing any output - this is NOT a startup stall: ${REFUSAL_STDERR}" >&2
  RETRY_AFTER_SECS=$(grep -Eio 'retry[-_ ]?after[^0-9]{0,6}[0-9]+' "$STDERR_FILE" 2> /dev/null \
    | grep -Eo '[0-9]+$' | head -1 || true)
  if [ -n "$RETRY_AFTER_SECS" ]; then
    echo "opencode-adapter.sh: the tool asked for ${RETRY_AFTER_SECS}s (~$((RETRY_AFTER_SECS / 60)) min) before the next attempt; retrying sooner hits the same wall." >&2
  fi
  echo "opencode-adapter.sh: this is exit 126 (the tool declined), NOT 125 (never started, transient, worth retrying soon). The stream is empty, so there is nothing to salvage either." >&2
elif [ -f "$NEVER_STARTED_MARKER" ] && [ ! -s "$RAW_OUTPUT_FILE" ]; then
  rm -f "$NEVER_STARTED_MARKER" "$TIMEOUT_MARKER"
  EXIT_CODE=125
  echo "opencode-adapter.sh: STALLED AT STARTUP - opencode never produced any output within ${STARTUP_GRACE_SECS}s, across ${ATTEMPT} attempt(s), and was killed." >&2
  echo "opencode-adapter.sh: this is NOT a slow review. There is nothing to salvage - $RAW_OUTPUT_FILE is empty. Either opencode did not get past creating its session, or its provider never answered." >&2
  echo "opencode-adapter.sh: this is not a fault in the prompt or the model. The one proven cause, waiting on an inherited stdin, is ruled out here: this adapter passes /dev/null." >&2
  echo "opencode-adapter.sh: to diagnose, compare the tail of ~/.local/share/opencode/log/opencode.log against a healthy run: a good run logs 'init' then 'created id=ses_...'; a stalled one logs 'init' and stops. See also ${STDERR_FILE}." >&2
  echo "opencode-adapter.sh: earlier stalls came in windows of minutes, so retrying later may work. Raise the grace period with AK_REVIEW_STARTUP_GRACE_SECS if this machine is simply slow to start." >&2
elif [ -f "$TIMEOUT_MARKER" ] || [ -f "$NEVER_STARTED_MARKER" ]; then
  # Either the ceiling fired, or the startup probe killed a run that turned out
  # to have produced output after all (it flushed while being signalled). Both
  # leave a partial stream, so both are 124 — the code that means "salvageable".
  rm -f "$TIMEOUT_MARKER" "$NEVER_STARTED_MARKER"
  EXIT_CODE=124
  echo "opencode-adapter.sh: TIMEOUT - opencode was killed after producing partial output." >&2
  echo "opencode-adapter.sh: the partial stream is at $RAW_OUTPUT_FILE - run the salvage path (opencode-extract-subagents.sh FIRST, then opencode-extract-report.sh, then opencode-extract-cost.sh)." >&2
elif [ "$EXIT_CODE" -eq 125 ]; then
  # 125 is reserved for the marker-confirmed startup stall above. opencode
  # exiting 125 on its own would otherwise reach the caller as "every attempt
  # stalled, nothing to salvage" — a specific, wrong story about an ordinary
  # tool failure. Remapped to a generic failure; its stderr is forwarded below
  # and carries the real reason.
  EXIT_CODE=1
  echo "opencode-adapter.sh: opencode exited 125 on its own. That code is reserved by this adapter for a startup stall, so it has been remapped to 1 to avoid a false 'never started' report. The tool's own error follows." >&2
fi

if [ -s "$STDERR_FILE" ]; then
  cat "$STDERR_FILE" >&2
fi

if grep -q "auto-rejecting" "$STDERR_FILE" 2> /dev/null; then
  DENIED_COUNT=$(grep -c "auto-rejecting" "$STDERR_FILE" 2> /dev/null || echo 0)
  echo "opencode-adapter.sh: WARNING - opencode denied ${DENIED_COUNT} permission request(s); the review ran without full repository access." >&2
  # Naming the paths is the difference between a warning the caller can weigh and
  # one they can only worry about: a rejected /tmp scratch path is harmless, a
  # rejected source directory means the review never read the code it reported on.
  # The detail is already in the sidecar; withholding it just forces a second look.
  grep "auto-rejecting" "$STDERR_FILE" 2> /dev/null | head -5 | sed 's/^/opencode-adapter.sh:   denied: /' >&2
  [ "$DENIED_COUNT" -gt 5 ] && echo "opencode-adapter.sh:   … and $((DENIED_COUNT - 5)) more; see $STDERR_FILE" >&2
  echo "opencode-adapter.sh: judge these before trusting the report - a denied source path means the review never read what it describes." >&2
fi

# A rule that says `deny` leaves no trace on stderr: opencode reports it only as a
# failed tool call in the stream and goes on. A review whose `git merge-base` was
# denied may then describe a diff it never saw, so the count is announced here.
if [ -s "$RAW_OUTPUT_FILE" ]; then
  BLOCKED=$(jq -Rr 'fromjson? | select(.type? == "tool_use" and .part.state.status? == "error")
    | select(.part.state.error? // "" | tostring | contains("rule which prevents you from using"))
    | "\(.part.tool): \(.part.state.input | .command? // .filePath? // tostring)" | gsub("\n"; " ") | .[0:200]' \
    "$RAW_OUTPUT_FILE" 2> /dev/null || echo "")
  if [ -n "$BLOCKED" ]; then
    echo "opencode-adapter.sh: WARNING - the read-only rules blocked $(grep -c '' <<< "$BLOCKED") tool call(s); check that the review read what it describes:" >&2
    head -5 <<< "$BLOCKED" | sed 's/^/opencode-adapter.sh:   blocked: /' >&2
  fi
fi

# Did the TOOL refuse, as opposed to failing or timing out? Measured 2026-08-31:
# a codex review ran 25 minutes and then hit the account's usage limit, saying so
# plainly in the stream — while the adapter passed the tool's bare exit code
# through, so the caller learned that something broke but never what.
#
# 126 is reserved for this: the tool declined to continue, and retrying now is
# futile for a reason that is neither 124 (timed out, salvage) nor 125 (never
# started, transient). A quota resets on a clock; a budget cap needs raising.
#
# Our own markers outrank this. 124/125 record what THIS adapter did to the
# process and are certain; an error event only reports what the tool said, and a
# timed-out run may carry both. Checked last, and only when nothing else claimed
# the exit code.
if [ "$EXIT_CODE" -ne 0 ] && [ "$EXIT_CODE" -ne 124 ] && [ "$EXIT_CODE" -ne 125 ] && [ -s "$RAW_OUTPUT_FILE" ]; then
  REFUSAL=$(jq -R 'fromjson? // empty' "$RAW_OUTPUT_FILE" 2> /dev/null \
    | jq -rs '[.[] | select(.type == "error")] | last | if . then (.error.data.message // .error.name // "no reason given") else empty end' 2> /dev/null || echo "")
  if [ -n "$REFUSAL" ]; then
    EXIT_CODE=126
    echo "opencode-adapter.sh: TOOL REFUSED - the run was ended by the tool itself, not by this adapter: ${REFUSAL}" >&2
    echo "opencode-adapter.sh: this is exit 126, distinct from 124 (timed out, partial output worth salvaging) and 125 (never started, usually transient). Retrying immediately will hit the same wall." >&2
    echo "opencode-adapter.sh: whatever the tool produced before refusing is still in $RAW_OUTPUT_FILE." >&2
  fi
fi

exit "$EXIT_CODE"
