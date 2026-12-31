#!/bin/bash
# Drives check.py on small projects. Contract: it finds the real problem, stays quiet on a valid
# project, names what it did not check, and never prints a credential.
# shellcheck disable=SC2016  # npm variables and Markdown backticks are meant literally
set -euo pipefail

CHECK="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/check.py"
WORK="$(cd "$(mktemp -d)" && pwd -P)"
trap 'rm -rf "$WORK"' EXIT

# put <path> <content>: write a file of the current project.
put() {
  mkdir -p "$(dirname "$P/$1")"
  printf '%s\n' "$2" > "$P/$1"
}
# project <name>: start a new, empty project in its own repository.
project() {
  P="$WORK/$1"
  mkdir -p "$P"
  git -C "$P" init -q
}
check() { OUT=$(python3 "$CHECK" "${1:-$P}" 2>&1) || fail "check.py exited with $?"; }
fail() { printf 'FAIL %s: %s\n%s\n' "$(basename "$P")" "$1" "${OUT:-}"; exit 1; }
has() { grep -qF -- "$1" <<< "$OUT" || fail "expected: $1"; }
hasnt() { ! grep -qF -- "$1" <<< "$OUT" || fail "unexpected: $1"; }

project valid
put package.json '{"private": true, "workspaces": ["**"], "scripts": {"lint": "biome check"},
  "devDependencies": {"@biomejs/biome": "2.0.0", "typescript": "6.0.0"}}'
put tsconfig.json '{ /* comment */ "compilerOptions": {"paths": {"@/*": ["./*"]},}, }'
put .npmrc '//registry.npmjs.org/:_authToken=${NPM_TOKEN}'
put apps/web/package.json '{"private": true, "scripts": {"lint": "biome check"}}'
check
has "PACKAGES 2:"
has "TOTAL 0"

# A script can hold a credential, and so can .npmrc. Neither may be printed.
project secrets
put package.json '{"private": true, "scripts": {"l": "API_KEY=sekret prettier --token=sekret ."}}'
put .npmrc '//registry.npmjs.org/:_authToken=sekret'
check
has 'script "l" runs `prettier`'
has "FINDING critical | .npmrc:1"
hasnt sekret
printf '.npmrc\n' > "$P/.gitignore"
check
has "FINDING medium | .npmrc:1"
rm -rf "$P/.git"
OUT=$(GIT_CEILING_DIRECTORIES="$WORK" python3 "$CHECK" "$P")
has "Whether git ignores it is unknown"
OUT=$(PATH=/nonexistent "$(command -v python3)" "$CHECK" "$P" 2>&1) || fail "stopped without git"
has "FINDING critical | .npmrc:1"

# Started in a package, the root .npmrc still counts: npm and pnpm read it.
project nested
put package.json '{"private": true, "workspaces": ["p/*"]}'
put .npmrc '//registry.npmjs.org/:_authToken=sekret'
put p/a/package.json '{"private": true}'
check "$P/p/a"
has "FINDING critical | .npmrc:1"

# Without PyYAML the packages are found in both list styles.
n=0
for list in '["p/*"]' $'\n  - "p/*"'; do
  project "yaml$((++n))"
  put package.json '{"private": true}'
  put pnpm-workspace.yaml "packages: $list"
  put p/a/package.json '{"private": true}'
  put no-yaml/yaml.py 'raise ImportError'
  OUT=$(PYTHONPATH="$P/no-yaml" python3 "$CHECK" "$P")
  has "PACKAGES 2:"
done

project eslint
put package.json '{"private": true, "devDependencies": {"eslint": "^10.0.0"}}'
put eslint.config.js 'export default []'
put .eslintrc-auto-import.json '{}'
check
has "TOTAL 0"
put .eslintrc.json '{}'
check
has "FINDING medium | .eslintrc.json"

# Every tsc command counts, --target wins over the file, and -b names its own projects.
project target
put package.json '{"private": true, "engines": {"node": ">=18"}, "devDependencies": {"typescript": "6"},
  "scripts": {"a": "tsc -p a.json", "b": "tsc -b b.json", "c": "tsc -p c.json --target es2020"}}'
put a.json '{"compilerOptions": {"target": "es2020"}}'
put b.json '{"compilerOptions": {"target": "esnext"}}'
put c.json '{"compilerOptions": {"target": "esnext"}}'
check
has "FINDING medium | b.json"
has "TOTAL 1"

# The nearest package.json decides how Node loads a .js file.
project modules
put package.json '{"private": true, "type": "module", "scripts": {"a": "node a/x.js", "b": "node b/x.js"}}'
put a/package.json '{"type": "commonjs"}'
put a/x.js 'module.exports = 1'
put b/x.js 'module.exports = 1'
check
has "FINDING high | b/x.js"
has "TOTAL 1"

# A config that extends a generated file is a gap until the framework has written it.
project generated
put package.json '{"private": true, "devDependencies": {"typescript": "6"}}'
put tsconfig.json '{"extends": "./.svelte-kit/tsconfig.json"}'
put node_modules/.bin/tsc "#!/bin/sh
echo \"error TS5083: Cannot read file '$P/.svelte-kit/tsconfig.json'.\"; exit 1"
chmod +x "$P/node_modules/.bin/tsc"
check
has "TOTAL 0"
has "NOT CHECKED options (it extends a generated file"

echo "PASS: test-check.sh"
