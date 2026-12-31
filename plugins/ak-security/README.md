# ak-security

A security checklist for TypeScript web apps with React and Next.js: access control, Server Actions,
the server/client boundary, XSS and CSP, sessions, outgoing requests, supply chain, and LLM features.

## Skills

| Skill | Description |
|-------|-------------|
| `code-security` | Checklist for writing and reviewing security-relevant code; also starts on its own |

## Usage

```text
/plugin install ak-security@ak-marketplace
/ak-security:code-security src/app/api
```

## What it does not do

It is a checklist, not a scanner. For the changes on a branch use Claude Code's `/security-review`; for
a check on every edit install the official `security-guidance` plugin. Neither the checklist nor these
tools replace a dependency audit.
