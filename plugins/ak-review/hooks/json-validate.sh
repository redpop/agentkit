#!/bin/bash
# Validates JSON files after Write/Edit operations.
# Reads hook input from stdin, extracts file path, validates if .json.
# Exit 0 = ok, Exit 2 = blocking error (invalid JSON).

INPUT=$(cat)
FILE_PATH=$(echo "$INPUT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('tool_input',{}).get('file_path','') or d.get('tool_response',{}).get('filePath',''))" 2>/dev/null)

# Skip if no file path or not a JSON file
[ -z "$FILE_PATH" ] && exit 0
case "$FILE_PATH" in *.json) ;; *) exit 0 ;; esac

# Skip if file doesn't exist (was deleted)
[ ! -f "$FILE_PATH" ] && exit 0

# These files are JSONC: their tools accept comments and trailing commas, so a
# strict parser would report a valid file as broken. ESLint strips comments only.
# Every other .json is strict. The names are matched without their directory, since
# `*` in a case pattern matches `/` too (`packages/tsconfig/package.json`).
validate() {
  local dir="${FILE_PATH%/*}" name="${FILE_PATH##*/}"
  case "${dir##*/}/$name" in
    */tsconfig*.json | */jsconfig*.json | .vscode/*.json | */devcontainer.json | */.devcontainer.json | \
      */turbo.json | */nx.json | */angular.json | */deno.json | */.eslintrc.json)
      # A string is matched first and kept, so `//` inside one is not a comment.
      python3 - "$FILE_PATH" "$name" <<'PY'
import json, re, sys

STRING = r'("(?:\\.|[^"\\])*")'
text = open(sys.argv[1], encoding="utf-8-sig").read()
text = re.sub(STRING + r"|//[^\n]*|/\*.*?\*/", lambda m: m.group(1) or " ", text, flags=re.S)
if sys.argv[2] != ".eslintrc.json":
    # Only after a value: `{,}` and `[,]` are broken in JSONC too.
    text = re.sub(STRING + r"|(?<=[\w\"}\]])\s*,(?=\s*[}\]])", lambda m: m.group(1) or "", text, flags=re.S)
json.loads(text)
PY
      ;;
    *) python3 -m json.tool "$FILE_PATH" ;;
  esac
}

# Validate JSON syntax
if ! validate > /dev/null 2>&1; then
  echo "JSON syntax error in $FILE_PATH" >&2
  exit 2
fi

exit 0
