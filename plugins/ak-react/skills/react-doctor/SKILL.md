---
name: react-doctor
description: >
  Run after making React changes to catch issues early. Use when reviewing code, finishing a
  feature, or fixing bugs in a React project.
---

# React Doctor

Scans the changed React code for security, performance, correctness and architecture issues.

## Usage

New issues in uncommitted changes, new files included:

```bash
npx -y react-doctor@latest . --verbose --scope changed --include-untracked \
  --no-telemetry --no-supply-chain
```

Changes that are already committed: add `--base <branch>`, for example `--base origin/main`.
Every issue in the changed files, old ones too: `--scope files` instead of `--scope changed`.

`--no-telemetry` and `--no-supply-chain` keep the run from sending data about the project. Leave one
out only when the user asks for it. The 0-100 score is computed by a web service, so it is missing with
these flags; the findings are not.

## Workflow

1. Run the command. Exit code 1 means either that it found errors or that it never started, for
   example on an npm error. Only a printed report counts as a scan.
2. Read the output before calling it clean. "No changed files" or "skipping" means nothing was
   checked: say so, or choose the right `--base`.
3. Judge each finding against the code. Fix the errors that are real, name the ones that are not.
4. Run it again and report what is left.

Do not run `react-doctor install` unless the user asks: it writes hooks and agent files into the project.
