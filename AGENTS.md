# AGENTS.md

> `CLAUDE.md` is a symlink pointing to this file.

This file provides guidance to AI agents (Claude Code, Warp AI, etc.) when working with the AgentKit repository.

## Project overview

Claude Code plugin marketplace (`ak-marketplace`) with 20 independently installable plugins, 28 skills, 8 agents, a mod switcher with eight mods,
and domain knowledge bases. Built on the official Claude Code Plugin Architecture.

## Dev environment

No build step required — the codebase is Markdown, JSON, and shell scripts, plus nine TSX
hooks modules (`ak-mods`, `ak-keepwarm`, `ak-session-id`, `ak-usage`, `ak-ci`, `ak-pause`, `ak-showcase`, `ak-todo`, `ak-skills`) that Claude Code loads directly.

CI (`.github/workflows/check.yml`) runs the markdown, JSON, shell and plugin validate/test checks
below on pull requests and pushes to `main`; it lints only the changed Markdown under `plugins/`.
The type-check needs declarations that only a logged-in Claude Code session writes to disk, so it
runs locally only.

A pushed `v*` tag starts `.github/workflows/release.yml`, which publishes the GitHub release with
that version's `CHANGELOG.md` section as its notes, or replaces the notes of one that exists. A tag
without its `## [X.Y.Z]` section fails the run. Nobody creates a release by hand. GitHub starts no
run when more than three tags are pushed at once: publish each of those with
`gh workflow run release.yml -f tag=vX.Y.Z`.

**Test a plugin locally:**

```bash
claude --plugin-dir ./plugins/ak-review
```

**Test full marketplace:**

```bash
claude plugin marketplace add .
```

**Validate markdown formatting:**

```bash
markdownlint-cli2 "plugins/**/*.md"
```

**Validate JSON files:**

```bash
python3 -m json.tool .claude-plugin/marketplace.json > /dev/null
python3 -m json.tool plugins/ak-review/.claude-plugin/plugin.json > /dev/null
```

**Validate shell scripts:**

```bash
shellcheck plugins/ak-review/hooks/markdown-format.sh
```

**Validate and test the hooks modules (`ak-mods` and its mods):**

```bash
claude plugin validate plugins/ak-mods
claude plugin test plugins/ak-mods
claude plugin test plugins/ak-mods/tests/fixture
claude plugin validate plugins/ak-keepwarm
claude plugin test plugins/ak-keepwarm
claude plugin validate plugins/ak-session-id
claude plugin test plugins/ak-session-id
claude plugin validate plugins/ak-usage
claude plugin test plugins/ak-usage
claude plugin validate plugins/ak-ci
claude plugin test plugins/ak-ci
claude plugin validate plugins/ak-pause
claude plugin test plugins/ak-pause
claude plugin validate plugins/ak-showcase
claude plugin test plugins/ak-showcase
claude plugin validate plugins/ak-todo
claude plugin test plugins/ak-todo
claude plugin validate plugins/ak-skills
claude plugin test plugins/ak-skills
```

The third command loads the test-only fixture mod with `ak-mods` absent and proves it fails
open. `tests/fixture/` is a harness (version 0.0.0), not a plugin: it gets no marketplace entry.

Type-check (zero errors expected). `claude -p` never lays `.claude-plugin/types/`, so build a
tsconfig outside the repo from the API declarations the plugin-authoring skill ships
(`$DTS` = its `types/claude-code.d.ts`; the fixture and the mods also need the `ak-mods`
contract). The file
exists once a Claude Code session has loaded the `plugin-authoring` skill, which names its folder;
the path varies per machine and Claude Code version; with several, the recipe takes the newest
version. It runs in a subshell and stops there if `$DTS` is empty, leaving your shell open.

```bash
(
T=$(mktemp -d); R=$(git rev-parse --show-toplevel)
DTS=$(find /private/tmp -path '*plugin-authoring/types/claude-code.d.ts' 2>/dev/null | sort -V | tail -n 1)
[ -n "$DTS" ] || { echo "claude-code.d.ts not found: load the plugin-authoring skill first" >&2; exit 1; }
mkdir -p "$T/types/claude-code" "$T/fx/claude-code" "$T/fx/ak-mods"
cp "$DTS" "$T/types/claude-code/index.d.ts"; cp "$DTS" "$T/fx/claude-code/index.d.ts"
cp "$R/plugins/ak-mods/types/index.d.ts" "$T/fx/ak-mods/"
O='"target":"es2023","lib":["es2023"],"types":[],"module":"esnext","moduleResolution":"bundler","strict":true,"noUncheckedIndexedAccess":true,"noEmit":true,"skipLibCheck":true,"jsx":"react","jsxFactory":"h","jsxFragmentFactory":"Fragment"'
F=$R/plugins/ak-mods
echo "{\"compilerOptions\":{$O},\"include\":[\"$T/types\",\"$F/hooks\",\"$F/types\",\"$F/tests\"]}" > "$T/mods.json"
echo "{\"compilerOptions\":{$O},\"include\":[\"$T/fx\",\"$F/tests/fixture\"]}" > "$T/fixture.json"
K=$R/plugins/ak-keepwarm
echo "{\"compilerOptions\":{$O},\"include\":[\"$T/fx\",\"$K/hooks\",\"$K/tests\"]}" > "$T/keepwarm.json"
S=$R/plugins/ak-session-id
echo "{\"compilerOptions\":{$O},\"include\":[\"$T/fx\",\"$S/hooks\",\"$S/tests\"]}" > "$T/session-id.json"
U=$R/plugins/ak-usage
echo "{\"compilerOptions\":{$O},\"include\":[\"$T/fx\",\"$U/hooks\",\"$U/tests\"]}" > "$T/usage.json"
C=$R/plugins/ak-ci
echo "{\"compilerOptions\":{$O},\"include\":[\"$T/fx\",\"$C/hooks\",\"$C/types\",\"$C/tests\"]}" > "$T/ci.json"
P=$R/plugins/ak-pause
echo "{\"compilerOptions\":{$O},\"include\":[\"$T/fx\",\"$P/hooks\",\"$P/tests\"]}" > "$T/pause.json"
W=$R/plugins/ak-showcase
echo "{\"compilerOptions\":{$O},\"include\":[\"$T/fx\",\"$W/hooks\",\"$W/types\",\"$W/tests\"]}" > "$T/showcase.json"
D=$R/plugins/ak-todo
echo "{\"compilerOptions\":{$O},\"include\":[\"$T/fx\",\"$D/hooks\",\"$D/types\",\"$D/tests\"]}" > "$T/todo.json"
K2=$R/plugins/ak-skills
echo "{\"compilerOptions\":{$O},\"include\":[\"$T/fx\",\"$K2/hooks\",\"$K2/types\",\"$K2/tests\"]}" > "$T/skills.json"
npx -y -p typescript@5 tsc -p "$T/mods.json" && npx -y -p typescript@5 tsc -p "$T/fixture.json" &&
  npx -y -p typescript@5 tsc -p "$T/keepwarm.json" && npx -y -p typescript@5 tsc -p "$T/session-id.json" &&
  npx -y -p typescript@5 tsc -p "$T/usage.json" && npx -y -p typescript@5 tsc -p "$T/ci.json" &&
  npx -y -p typescript@5 tsc -p "$T/pause.json" && npx -y -p typescript@5 tsc -p "$T/showcase.json" &&
  npx -y -p typescript@5 tsc -p "$T/todo.json" && npx -y -p typescript@5 tsc -p "$T/skills.json"
)
```

**Validate the CodeRabbit config:**

```bash
coderabbit config validate
```

`.coderabbit.yaml` holds review scope and path-specific instructions. It deliberately does not
repeat the conventions in this file — CodeRabbit discovers `AGENTS.md` on its own.

## Monorepo structure

This is a monorepo — each plugin directory can contain its own AGENTS.md for plugin-specific context. The closest AGENTS.md to the edited file takes precedence.

```
.claude-plugin/marketplace.json    ← Root marketplace config
plugins/{plugin-name}/
├── .claude-plugin/plugin.json     ← Plugin metadata
├── skills/{skill}/SKILL.md        ← Slash commands (/plugin:skill args)
├── agents/{name}.md               ← Sub-agents (via Task tool)
├── knowledge/                     ← Domain reference files (optional)
├── hooks/hooks.json               ← Hook definitions (optional)
├── hooks/register.tsx             ← Hooks modules (TSX, optional; ak-mods and its mods)
├── types/index.d.ts               ← Types a plugin adds to `$` (optional; ak-mods)
└── README.md
```

| Plugin | Skills | Agents | Extras |
| -------- | -------- | -------- | -------- |
| `ak-review` | 10 | - | hooks, markdownlint config, knowledge/ (4 files), own AGENTS.md |
| `ak-git` | 1 | 2 | |
| `ak-meta` | 4 | 2 | |
| `ak-improve` | - | 2 | knowledge/ (1 file) |
| `ak-knowledge` | 4 | 1 | |
| `ak-naming` | 1 | - | scripts/ (7 files), knowledge/ (4 files) |
| `ak-mods` | - | - | hooks module (TSX), types/, LICENSE-lucide (icons, ISC) |
| `ak-keepwarm` | - | - | hooks module (TSX), tests/, LICENSE (upstream MIT) |
| `ak-session-id` | - | - | hooks module (TSX), tests/ |
| `ak-showcase` | - | - | hooks module (TSX), types/, tests/ |
| `ak-todo` | - | - | hooks module (TSX), types/, tests/ |
| `ak-skills` | - | - | hooks module (TSX), types/, tests/ |
| `ak-usage` | - | - | hooks module (TSX), tests/ |
| `ak-ci` | - | - | hooks module (TSX), types/, tests/ |
| `ak-pause` | - | - | hooks module (TSX), tests/ |
| `ak-notifications` | - | - | hooks |
| `ak-react` | 2 | - | knowledge/ (1 file) |
| `ak-security` | 3 | - | knowledge/ (43 files) |
| `ak-js` | 1 | 1 | knowledge/ (13 files) |
| `ak-writing` | 2 | - | knowledge/ (4 files), evals/ |

## Code style guidelines

### SKILL.md format

```yaml
---
name: skill-name
description: When this skill should be used
---
```

Body: Arguments parsing (`$ARGUMENTS`), Execution workflow, Output format template. Skills route to agents via `Task tool with subagent_type="{agent-name}"`.

### Agent .md format

```yaml
---
name: agent-name-kebab-case
description: |
  When to invoke this agent.
  <example>Use when...</example>
---
```

Body: Identity statement, Core expertise, Knowledge references (`${CLAUDE_PLUGIN_ROOT}/knowledge/`), Methodology (numbered phases), Output format. Target 60-120 lines.

### plugin.json

Required: `name`, `description`, `version`. Optional: `hooks` (path to hooks.json), `mcpServers`
(path to .mcp.json), `types` (path to the `.d.ts` contract a hooks module adds to `$`),
`dependencies` (plugins installed with it, such as `["ak-mods"]` for a mod).

### marketplace.json

Each plugin entry needs `name`, `source` (relative path), `version`, `category`.

### Skill arguments

All skill arguments use `--` prefix for consistency: `--commit`, `--push`, `--ship`. The `$ARGUMENTS` placeholder receives the raw user input; the skill parses flags from it.

### Hooks (hooks.json)

Two forms. Shell hooks use the wrapper `{"description": "...", "hooks": {...}}`; the
`${CLAUDE_PLUGIN_ROOT}` variable resolves to the plugin's absolute directory at runtime. Hook scripts
`exit 0`, also when their tool is missing. The one exception is a `PostToolUse` validator with a
finding Claude should fix: it writes the finding to stderr and exits 2. That blocks nothing, because
the edit has already happened; stderr from a hook that exits 0 never reaches Claude. A hooks module
(`ak-mods` and its mods) names TypeScript files instead: `{ "modules": ["./register.tsx"] }`.

### Mods

A request to build or change a mod ("write a mod", a band segment, a pane, a toast) means an
AgentKit mod in this repository: its own plugin in `plugins/ak-<name>/`, switched by `ak-mods`.
Read [Writing an AgentKit mod](docs/mods/writing-a-mod.md) first and follow its recipe, rules and
testing section. Claude Code's `plugin-authoring` skill is the reference for the hooks API and its
types, but it writes a mod into a session folder outside the repository and knows nothing of the
`ak-mods` contract: build here, not there. `plugins/ak-usage` and `plugins/ak-ci` are complete
examples.

## Commit and PR guidelines

Rules for `git log`, not review criteria for diffs.

- Subject: conventional commits (`feat:`, `fix:`, `docs:`, `refactor:`), scoped by plugin where one
  applies — `feat(ak-react): add hydration mismatch rule`. Imperative, **72 characters max**, which
  is about 55 after a `feat(ak-knowledge):` prefix. Readable on its own — `git log --oneline`
  shows nothing else.
- Body: blank line, wrapped at 72, answers **why**; the diff is the what. A mechanical change gets
  no body at all.
- **Never in a body**: measurements, test output, rebase archaeology, rejected alternatives,
  session narration ("as requested"). Correcting an earlier commit's claim is why, and stays.
- One reason per paragraph, about 15 lines. More belongs in `docs/solutions/`, linked from one line
  in the body.

Versions stay synchronized across `marketplace.json` and all `plugin.json` files (currently
`1.80.3`) — that one **is** checkable in a diff. The one exception is the test-only harness
`plugins/ak-mods/tests/fixture`, which stays at `0.0.0`.

## Task completion workflow

After implementing changes, follow the task-completion skill
(`.claude/skills/task-completion/SKILL.md`): validate → simplify → review →
docs → re-validate → version & changelog.

## Important conventions

- Agents can analyze code and implement changes directly (Edit/Write tools enabled)
- Knowledge files are referenced explicitly in agents via `${CLAUDE_PLUGIN_ROOT}/knowledge/path`
- The `$ARGUMENTS` placeholder receives user input in skills
- Documentation is written in English
- **This repository is public: nothing in it may point to a real project.** No client or project
  name, real ticket key, person or local path in a skill, doc, example, test or changelog. Ticket
  examples are `ABC-123` or `ABC-XXXX`, paths are `/Users/you/…`. A finding from a real project is
  described by what was measured, never by where. Session handoffs (`docs/handoffs/`) are
  gitignored for this reason
- When adding, removing, or modifying plugins, skills, agents, or hooks, update the corresponding documentation in `docs/` (detail files and index READMEs) and the root `README.md` plugin table
- The `markdown-format.sh` hook requires `markdownlint-cli2` (Homebrew preferred, npx fallback)
- Before debugging from scratch, check `docs/solutions/` for previously documented fixes and reusable patterns — the project knowledge base grows via `/ak-knowledge:log` and is organized by track (bug fixes and knowledge/best-practices)
- **When you add a case to something, hunt down every sentence that still describes only the old one.** A behaviour
  that gains a second case leaves stale claims behind — in the same file, in a contract table above it, on a doc
  page, in a test's name. This is the most frequent defect in this repo's own history: it occurred five times while
  building the `setup` skill for 1.21.0, every time caught by a review and never by the author, and the fifth was
  created by the fix for the fourth. Adding the branch is the easy half; the search afterwards is the work. Grep for
  the _old case's wording_ across the plugin and `docs/`, not just the line you edited
