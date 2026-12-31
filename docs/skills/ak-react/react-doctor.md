# React Doctor

> Scan your React codebase for security, performance, correctness, and architecture issues.

## Overview

Runs `react-doctor` on the changed files and reports security vulnerabilities, performance bottlenecks,
correctness bugs, and architecture smells. Claude judges each finding against the code, fixes the real
ones, and runs the scan again.

## Usage

```text
/ak-react:react-doctor
```

No arguments. The skill runs this command in the current project:

```bash
npx -y react-doctor@latest . --verbose --scope changed --include-untracked --no-telemetry --no-supply-chain
```

`--scope changed` reports only issues that the changes introduced, not older ones in the same files
(`--scope files` reports those too). `--include-untracked` adds new files that git does not know yet. For committed work the skill adds `--base <branch>`. The two `--no-` flags keep the run
from sending data about the project; the 0-100 score comes from a web service and is missing then.

## Examples

```text
/ak-react:react-doctor
```

Scans the uncommitted changes and lists the findings, then fixes the ones that hold up.

## When to Use

- After implementing a React feature or bug fix
- During code review to catch issues early
- Before committing changes to validate React code quality
- As part of a finalize/completion workflow

## Best Practices

- Fix errors first, then run it again
- "No changed files" is not a pass: nothing was checked
- Combine with [react-best-practices](./react-best-practices.md) for manual optimization guidance
- Run regularly during development, not just before release

## Related

- [react-best-practices](./react-best-practices.md) -- manual performance optimization guidelines
- [ak-review:coderabbit](../ak-review/coderabbit.md) -- broader code review beyond React-specific issues
