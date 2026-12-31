# Config Doctor

> Find problems between the config files of a JavaScript project.

## Overview

`/ak-js:config-doctor` checks how the config files of a project fit together: scripts against
dependencies, lockfiles against `packageManager`, the TypeScript target against `engines.node`, and
framework configs against the installed major version. It reports findings as critical, high, medium
or low, and lists what it could not check.

It is not Claude Code's built-in `/doctor`, which checks the Claude Code installation.

## Usage

```text
/ak-js:config-doctor
```

No arguments. The skill audits the current directory, including every package of an npm, pnpm, Yarn,
Bun or Lerna workspace. Started inside a workspace package, it audits that package and still counts
the tools installed at the workspace root.

The skill changes no files, installs nothing and uses no network. It needs `python3` 3.9 or newer.

## Examples

```text
/ak-js:config-doctor
```

Audits all config files below the current directory. To apply a fix, ask for it after the report, for
example "fix findings 1 and 3".

## When to Use

- After major dependency changes, such as an upgrade of Next.js or ESLint
- Before publishing a package
- When you take over an existing project
- After a change of the package manager

## How It Works

1. **Script.** `scripts/check.py` runs the checks that have one right answer. It parses each file as
   the format its tool reads, for example JSON with comments for `tsconfig.json` and YAML for
   `pnpm-workspace.yaml`. If `tsc` or Biome is installed in the project, it asks them whether they
   accept their config.
2. **Code configs.** Claude reads the Next.js, Astro, Vite, Tailwind and PostCSS configs and
   compares them with a short table of removed and deprecated settings.
3. **Report.** Claude looks at each critical and high finding once more, then prints the report.

The full list of checks, with the cases that are deliberately not reported, is in the
[skill](../../../plugins/ak-js/skills/config-doctor/SKILL.md).

## What It Does Not Check

- Option names in `vercel.json`, `turbo.json`, `nx.json`, Prettier and pnpm settings. It checks their
  syntax only; the tools report the rest themselves.
- The contents of ESLint, Nuxt and Svelte configs and of `vercel.ts`
- Options that TypeScript 7 no longer supports
- Outdated or vulnerable packages: use `npm outdated` and `npm audit`
- Unused dependencies: use [knip](https://knip.dev/)

The report says so where it applies to the project.

## Related

- [agents-md-improver](../ak-knowledge/agents-md-improver.md): audits AGENTS.md files
- [react-doctor](../ak-react/react-doctor.md): scans React code
