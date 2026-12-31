---
name: config-doctor
description: >
  Audit a JavaScript/Node project's configuration files for problems between files that no single
  tool reports, such as a script whose tool is not installed, a leaked npm token, or a Next.js
  config key that no longer works. Use when the user asks to "check package.json", "validate my
  tsconfig", "config doctor", "audit JS config", or after major dependency changes.
---

# Config Doctor

Checks how the config files of a JavaScript project fit together and reports findings by severity.
No arguments: it audits the current directory, including every package of an npm, pnpm, Yarn, Bun or
Lerna workspace.

**Read-only:** never change a file during the audit. Install nothing and use no network. Fix a
finding only when the user asks for it afterwards.

## Step 1: Run the checks

Run this from the project directory. It is one command, so nothing depends on the shell or on `cd`.

```bash
python3 "${CLAUDE_PLUGIN_ROOT}/skills/config-doctor/scripts/check.py" "$PWD"
```

It needs `python3` 3.9 or newer and no packages. It starts the project's own `tsc --showConfig` and
`biome check package.json` from `node_modules/.bin` when they are installed, and never downloads
them. Without PyYAML it still finds pnpm packages, but does not check YAML syntax or catalogs.

If it exits with "No package.json", tell the user and stop. Its output has four kinds of lines:

| Line | Meaning |
|------|---------|
| `FINDING <severity> \| <file>` | A problem, with what was found, why it matters and the fix |
| `READ <file> (<package> <major>)` | A code config that you read in step 2 |
| `NOT CHECKED <what>: <files>` | A gap that belongs in the report |
| `TOTAL` | The number of findings per severity |

### What it checks

| Check | Severity | Not reported |
|-------|----------|--------------|
| A config file does not parse as what it is (JSON, JSON with comments, or YAML) | critical | Comments in `tsconfig`, `turbo.json`, `nx.json`; YAML in `.prettierrc` |
| `.npmrc` holds a literal credential; medium if git ignores the file | critical | `${VAR}` references, `email` |
| `tsc` or Biome rejects its config | high | "No inputs were found" |
| A script starts a linter, formatter, test runner, `tsc` or `next` that is not installed | high | Tools of the workspace root; `turbo`, `nx`, `bun test`, `node --test` |
| A script calls `next lint` with Next.js 16 or newer | high | |
| eslintrc config with ESLint 10 or newer; medium if an `eslint.config.*` exists | high | ESLint 9 and older |
| Workspace patterns match no package | high | |
| `"type": "module"`, but a `.js` file in `bin` or in a `node` script uses `require` | high | `.js` files with `import`/`export` |
| Workspace packages declare incompatible majors; high for React, Vue and similar | medium | Peer ranges, `catalog:`, `workspace:`, overrides |
| Workspace packages declare different but compatible ranges | low | |
| `tsconfig.json`, but no TypeScript in the project | medium | |
| `packageManager` and lockfile disagree, or several managers have a lockfile | medium | |
| `target` is newer than the lowest Node in `engines.node` | medium | Projects where `tsc` emits nothing, such as Next.js and Vite apps |
| Publishable package without `description`, `license` or `repository` | medium | `"private": true` |

The newest `target` that a Node major runs in full: 18 → ES2022, 20 → ES2023, 22 → ES2024,
24 and 26 → ES2025. `ESNext` needs Node 24 or newer.

## Step 2: Read the code configs

Read each file on a `READ` line and compare it with the rows for its package. Skip keys in comments.
Report only what the file shows, and nothing about packages or versions the table does not name.

| Package | Look for | Severity | Fix |
|---------|----------|----------|-----|
| next 16+ | `experimental.dynamicIO`, `experimental.ppr`: the build stops | high | Remove them; `cacheComponents` replaces both, but is a migration |
| next 16+ | `serverRuntimeConfig`, `publicRuntimeConfig`: ignored | high if code still calls `getConfig()`, else medium | Environment variables |
| next 16+ | `eslint`, `amp`: ignored | medium | Remove; run the linter as its own script |
| next 16+ | `experimental.useCache`, `skipMiddlewareUrlNormalize`: deprecated | low | `cacheComponents` (a migration), `skipProxyUrlNormalize` |
| next 16+ | `middleware.*` file: deprecated | low | Rename file and function to `proxy`. Keep it if it needs the edge runtime, which `proxy` lacks |
| next 14+ | `images.domains`: deprecated | medium | `images.remotePatterns` with protocol and host |
| astro 5+ | `output: 'hybrid'`: rejected | high | Remove it; `static` now does the same |
| astro | `output: 'server'`, or a page with `prerender = false`, and no `adapter`: the build fails | high | Add the adapter of the host |
| vite | `.vue` or `.svelte` files and no plugin for them, also not through a framework | high | Add the plugin. React needs none to compile JSX |
| tailwindcss 4 | PostCSS plugin `tailwindcss`: throws | high | `@tailwindcss/postcss` |
| tailwindcss 4 | `autoprefixer`, `postcss-import`: not needed | low | Remove them; never recommend adding them |
| tailwindcss 4 | `tailwind.config.*` that no CSS file loads with `@config`: ignored | medium | Load it, or move the settings to CSS |
| tailwindcss 3 | `content` missing, empty, or matching no source file | high | Correct the patterns |

Sources, for when a version is newer than this table:
[Next.js 16](https://nextjs.org/docs/app/guides/upgrading/version-16),
[Astro 5](https://docs.astro.build/en/guides/upgrade-to/v5/),
[Astro adapters](https://docs.astro.build/en/guides/on-demand-rendering/),
[Tailwind 4](https://tailwindcss.com/docs/upgrade-guide),
[ESLint 10](https://eslint.org/docs/latest/use/migrate-to-10.0.0).

## Step 3: Report

Before you report a critical or high finding, look at the file it names. Drop it if the project
shows that it is wrong, and say so in one line. Never print the value of a credential.

```markdown
## Config Doctor Report

**Project**: <name> (<single package | workspace with N packages>, <package manager>)
**Findings**: <n> critical, <n> high, <n> medium, <n> low

### Critical

1. `<file>[:<line>]`: <what was found>
   - Why: <consequence>
   - Fix: <step>

### High / Medium / Low
(same format, numbering continues; leave out empty groups)

### Not checked
- <each NOT CHECKED line in plain words, and what would close the gap>
```

There is no score: a number would hide which finding matters. Without findings, say so in one
sentence and still list what was not checked. `tsc --showConfig` checks option names and values
only. It does not report options that TypeScript 7 no longer supports, so do not call a tsconfig
correct because it passed.
