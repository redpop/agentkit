# ak-js

Configuration check for JavaScript projects. It finds problems between config files that no single
tool reports.

## Installation

```text
/plugin install ak-js@ak-marketplace
```

## Skills

| Command | Description |
|---------|-------------|
| [`/ak-js:config-doctor`](./skills/config-doctor/SKILL.md) | Audit the config files of the current project and report findings by severity |

## What it finds

- Scripts that start a tool which neither the package nor the workspace root installs, and
  `next lint` on Next.js 16
- Credentials in plain text in `.npmrc`
- Config files that do not parse, with comments and YAML accepted where the tool accepts them
- Configs that the project's own `tsc` or Biome rejects
- eslintrc files that ESLint 10 ignores
- Workspace patterns without packages, and packages that declare incompatible versions
- Lockfiles that do not fit `packageManager`, a TypeScript `target` newer than `engines.node`,
  `require` in ES modules, and incomplete metadata of publishable packages
- Removed or deprecated settings in Next.js, Astro, Vite and Tailwind configs

Every report also names what was not checked, for example because a tool is not installed.

## Usage

```text
/ak-js:config-doctor
```

The skill takes no arguments and works on the current directory, including all packages of a
workspace. It changes no files, installs nothing and uses no network. To apply a fix, ask Claude for
it after the report.

It needs `python3` 3.9 or newer. With PyYAML it also checks YAML syntax and pnpm catalogs.

## Example output

```markdown
## Config Doctor Report

**Project**: my-app (single package, npm)
**Findings**: 1 critical, 1 high, 0 medium, 0 low

### Critical

1. `.npmrc:3`: `//registry.npmjs.org/:_authToken` holds a literal credential
   - Why: git does not ignore the file, so the credential is or will be in the history
   - Fix: use `${NPM_TOKEN}` and revoke the credential if it was ever committed

### High

2. `package.json`: `"lint": "next lint"` with Next.js 16
   - Why: Next.js 16 removed the command
   - Fix: call `eslint .` or `biome check`

### Not checked

- Option names in `vercel.json` (syntax only)
```

## License

MIT
