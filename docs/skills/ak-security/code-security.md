# Code Security

> A security checklist for TypeScript web apps with React and Next.js.

## Overview

Covers the mistakes that type checkers and linters do not see, in eight sections: access control,
Server Actions and Route Handlers, the server/client boundary, HTML and headers, login and sessions,
outgoing requests with files and queries, dependencies and CI, and LLM features. The skill follows
data from where it enters to where it takes effect, then checks the sections that apply.

It holds no list of CVEs. For known vulnerabilities it tells Claude to look up the current advisories.

## Usage

```text
/ak-security:code-security [scope or topic]
```

No flags. Trailing text names a file, a directory or a topic. Claude also starts the skill on its own
when it writes or reviews code the checklist covers.

## Examples

```text
/ak-security:code-security src/app/api
```

Checks the Route Handlers and reports each finding with `file:line`, who can exploit it, and the fix.

```text
/ak-security:code-security are my Server Actions protected?
```

Narrows the check to access control and Server Actions.

## When to Use

- Writing or reviewing code that decides who may read or change data
- Adding Server Actions, Route Handlers, webhooks or file uploads
- Setting up login, sessions or a Content Security Policy
- Building a feature that hands untrusted text to an LLM
- Writing a GitHub Actions workflow

## Related

- `/security-review`: Claude Code's own review of the changes on the current branch
- [`security-guidance`](https://code.claude.com/docs/en/security-guidance): official plugin that checks
  each edit
- [`claude-security`](https://code.claude.com/docs/en/claude-security): official plugin for a scan of a
  whole repository
