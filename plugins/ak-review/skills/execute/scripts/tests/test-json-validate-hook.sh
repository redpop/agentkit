#!/bin/bash
# Drives hooks/json-validate.sh with the input Claude Code passes to it.
#
# Contract: a broken file -> exit 2 with its name on stderr, which Claude Code hands
# to Claude as something to repair. That is why a false report is costly: a valid
# tsconfig.json with a comment in it was called broken and offered for repair.
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HOOK="$DIR/../../../../hooks/json-validate.sh"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

fail() { echo "FAIL: $1"; exit 1; }

# check <expected-exit> <relative-path> <content>
check() {
  mkdir -p "$(dirname "$WORK/$2")"
  printf '%s' "$3" > "$WORK/$2"
  local code=0 err
  err=$(jq -n --arg p "$WORK/$2" '{tool_input: {file_path: $p}}' | bash "$HOOK" 2>&1) || code=$?
  [ "$code" -eq "$1" ] || fail "$2: expected exit $1, got $code for: $3"
  if [ "$1" -eq 2 ]; then
    grep -qF "$WORK/$2" <<< "$err" || fail "$2: the message must name the file"
  fi
}

JSONC='{
  // line comment
  "a": 1, /* block
  comment */ "b": [1, 2,],
}'

# Case 1: files whose tools read JSONC may carry comments and trailing commas.
for f in tsconfig.json tsconfig.app.json jsconfig.json .vscode/settings.json \
  .devcontainer/devcontainer.json .devcontainer.json turbo.json; do
  check 0 "$f" "$JSONC"
done

# Case 2: the same text in a strict JSON file is still an error.
check 2 package.json "$JSONC"
check 2 sub/data.json '{"a": 1,}'
check 0 package.json '{"a": 1}'
# A directory that is named like a JSONC file changes nothing.
check 2 packages/tsconfig/package.json "$JSONC"
# ESLint strips comments, then parses strictly.
check 0 .eslintrc.json '{"root": true /* c */ }'
check 2 .eslintrc.json '{"root": true,}'

# Case 3: a string is not a comment, whatever it contains, and neither an escaped
# quote nor a comma before a bracket inside one may confuse the parser.
check 0 tsconfig.json '{"u": "https://x/*", "p": ["@/*", "a\"//b", ",]"], /* c */ "z": "*/"}'

# Case 4: a really broken JSONC file is still reported.
check 2 tsconfig.json '{"a": 1 "b": 2}'
check 2 tsconfig.json '{,}'
check 2 tsconfig.json '{"files": [,]}'
check 2 tsconfig.json '{"files": [1,,]}'
check 2 tsconfig.json '{"a": 1 /* never closed }'
check 2 tsconfig.json '{"a": "// not closed}'

echo "PASS: test-json-validate-hook.sh"
