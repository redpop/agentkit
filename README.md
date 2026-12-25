# AgentKit

Modular plugin marketplace for [Claude Code](https://docs.anthropic.com/en/docs/claude-code) — 20 plugins with 28 skills, 8 agents, a mod switcher with keep-warm, session-id, usage, CI, break, showcase, todo and skills mods, and domain knowledge bases for Git workflows, security, React, and more.

## Plugins

| Plugin | Skills | Agents | Description |
|--------|--------|--------|-------------|
| [**ak-git**](#ak-git--smart-git-operations) | 1 | 2 | Smart commits, change analysis, conflict resolution, releases |
| [**ak-ci**](#ak-ci--ci-for-the-merge-or-pull-request-at-a-glance) | — | — | Mod: one band segment with the merge request (GitLab) or pull request (GitHub) of the current branch, or of one the chat pushed from another worktree, and its pipeline or checks (`!12 4/7 3:12/~5m`), a button to open it and one to put a failed job's log in the prompt box |
| [**ak-improve**](#ak-improve--code-improvement) | — | 2 | Code refactoring and performance optimization agents |
| [**ak-js**](#ak-js--javascript-config-doctor) | 1 | 1 | JS config validation, 11 cross-file rules, monorepo-aware |
| [**ak-keepwarm**](#ak-keepwarm--keep-the-prompt-cache-warm) | — | — | Mod: `/keepwarm` pings the prompt cache before it expires; its band segment shows how long it stays warm |
| [**ak-knowledge**](#ak-knowledge--solution-documentation) | 4 | 1 | Solution docs, knowledge maintenance, AGENTS.md tools |
| [**ak-meta**](#ak-meta--project-management-tools) | 4 | 2 | Discovery, changelog generation, session handoff for the next AI session, quality assessment, diagrams |
| [**ak-naming**](#ak-naming--find-and-screen-names) | 1 | — | Find product, app and brand names and screen them: domains, companies and apps, EU trade marks, language risks |
| [**ak-mods**](#ak-mods--mod-switcher) | — | — | Mods pane: turn AgentKit mods on or off per chat, with standard mods, one global order and a theme; one band shared by all mods |
| [**ak-notifications**](#ak-notifications--macos-notifications) | — | — | macOS sound and banner notifications |
| [**ak-pause**](#ak-pause--breaks-at-a-glance) | — | — | Mod: one band segment with the time worked without a break, across sessions (`52 min am Stück`), a water hint with a button, and one nudge per block at a quiet moment |
| [**ak-react**](#ak-react--react--nextjs-development) | 2 | — | React and Next.js best practices, performance optimization, code scanning |
| [**ak-review**](#ak-review--quality-assurance) | 10 | — | CodeRabbit review, code explanation, finalize workflow, workflow management, dependency update skill generation, external review delegation, unattended external-tool execution with guided setup, validation hooks |
| [**ak-security**](#ak-security--security-guidelines) | 3 | — | OWASP security guidelines, LLM security, Semgrep static analysis |
| [**ak-session-id**](#ak-session-id--copy-the-session-id) | — | — | Mod: `/session-id` copies this session's id for another session's agent; its band segment shows the id's end with a copy button |
| [**ak-showcase**](#ak-showcase--style-guide-for-mods) | — | — | Mod: a style guide pane with every element, prop and variant a mod can draw, the code under each sample, dummy controls that trigger nothing |
| [**ak-skills**](#ak-skills--skills-used-in-the-session) | — | — | Mod: which skills this session used and how often, live in a pane (`/skill-log`); a band segment only when you turn it on |
| [**ak-todo**](#ak-todo--tasks-and-notes-for-the-session) | — | — | Mod: tasks and notes for one session that you and Claude both keep, in a pane and one band segment (`5 open · 4 notes`); add with `/todo`, `/note` or from selected chat text without interrupting Claude, and the list comes back when you reopen the session |
| [**ak-usage**](#ak-usage--context-and-rate-limit-at-a-glance) | — | — | Mod: one compact band segment with the context fill and the 5-hour limit as bars (`ctx ▬▬▬▬▬  5h ▬▬▬▬▬`, the empty cells dim) |
| [**ak-writing**](#ak-writing--prose-quality) | 2 | — | Remove AI-slop patterns from German and English prose: docs, commits, emails, blog posts, slides; clear German technical docs loosely based on ASD-STE100 |

## Installation

Requires [Claude Code](https://docs.anthropic.com/en/docs/claude-code) v1.0.33 or later; `ak-mods`
and the mods it switches need 2.1.309 or later (hooks-module support).

### Step 1: Add the marketplace

Open Claude Code and run:

```text
/plugin marketplace add redpop/agentkit
```

### Step 2: Install plugins

Install all plugins:

```text
/plugin install ak-review@ak-marketplace
/plugin install ak-git@ak-marketplace
/plugin install ak-ci@ak-marketplace
/plugin install ak-meta@ak-marketplace
/plugin install ak-improve@ak-marketplace
/plugin install ak-js@ak-marketplace
/plugin install ak-keepwarm@ak-marketplace
/plugin install ak-knowledge@ak-marketplace
/plugin install ak-mods@ak-marketplace
/plugin install ak-naming@ak-marketplace
/plugin install ak-notifications@ak-marketplace
/plugin install ak-pause@ak-marketplace
/plugin install ak-react@ak-marketplace
/plugin install ak-security@ak-marketplace
/plugin install ak-session-id@ak-marketplace
/plugin install ak-showcase@ak-marketplace
/plugin install ak-skills@ak-marketplace
/plugin install ak-todo@ak-marketplace
/plugin install ak-usage@ak-marketplace
/plugin install ak-writing@ak-marketplace
```

Or browse available plugins interactively with `/plugin` and go to the **Marketplaces** tab.

## Documentation

Detailed documentation for all components is available in the [`docs/`](docs/) directory:

- [Skills](docs/skills/) — All slash commands with usage examples
- [Agents](docs/agents/) — Specialized sub-agents and their capabilities
- [Hooks](docs/hooks/) — Automated actions on tool events
- [Mods](docs/mods/) — The Mods pane and how to write an AgentKit mod

## Plugin Details

### ak-git — Smart Git Operations

Intelligent Git workflow assistance with smart commit messages, change
analysis, conflict resolution, and releases.

#### Skills

| Skill | Purpose | Example |
|-------|---------|---------|
| [`/ak-git:operations`](docs/skills/ak-git/operations.md) | Smart commits, PR/MR creation, conflict resolution, change review, releases | `/ak-git:operations --ship` |

#### Agents

| Agent | Purpose |
|-------|---------|
| [git-conflict-specialist](docs/agents/ak-git/git-conflict-specialist.md) | Merge conflict analysis, resolution strategies, rebase issues |
| [git-workflow-specialist](docs/agents/ak-git/git-workflow-specialist.md) | Commit message generation, branch management, atomic commit strategies |

### ak-improve — Code Improvement

Code improvement agents for refactoring and performance optimization, with
a hypothesis-driven debugging framework for systematic root cause analysis.

#### Agents

| Agent | Purpose |
|-------|---------|
| [performance-optimizer](docs/agents/ak-improve/performance-optimizer.md) | Bottleneck identification, memory leak analysis, algorithmic optimization |
| [refactoring-expert](docs/agents/ak-improve/refactoring-expert.md) | Code refactoring with clean code principles and design patterns |

#### Knowledge

| File | Content |
|------|---------|
| hypothesis-debugging.md | Structured debugging with competing hypotheses, evidence standards, and arbitration |

### ak-js — JavaScript Config Doctor

JavaScript project configuration doctor: validates `package.json`, `tsconfig.json`,
framework configs, and enforces cross-file best practices with 11 custom rules.
Monorepo-aware from day 1.

#### Skills

| Skill | Purpose | Example |
|-------|---------|---------|
| [`/ak-js:config-doctor`](docs/skills/ak-js/config-doctor.md) | Scan project configs and produce a scored report | `/ak-js:config-doctor` |

#### Agents

| Agent | Purpose |
|-------|---------|
| [framework-config-analyzer](docs/agents/ak-js/framework-config-analyzer.md) | Phase-2 worker for JS/TS framework config analysis |

### ak-knowledge — Solution Documentation

Capture solved problems as structured, searchable solution documents
and keep them up to date.

#### Skills

| Skill | Purpose | Example |
|-------|---------|---------|
| [`/ak-knowledge:agents-md`](docs/skills/ak-knowledge/agents-md.md) | Convert CLAUDE.md files to AGENTS.md with symlinks | `/ak-knowledge:agents-md` |
| [`/ak-knowledge:agents-md-improver`](docs/skills/ak-knowledge/agents-md-improver.md) | Audit and improve AGENTS.md files with quality scoring | `/ak-knowledge:agents-md-improver` |
| [`/ak-knowledge:log`](docs/skills/ak-knowledge/log.md) | Log a recently solved problem for team knowledge | `/ak-knowledge:log` |
| [`/ak-knowledge:refresh`](docs/skills/ak-knowledge/refresh.md) | Review and maintain solution docs against current codebase | `/ak-knowledge:refresh` |

#### Agents

| Agent | Purpose |
|-------|---------|
| [solution-reviewer](docs/agents/ak-knowledge/solution-reviewer.md) | Validate generated solution docs for completeness and clarity |

### ak-meta — Project Management Tools

Discovery, changelog generation with automatic version detection, plugin quality
assessment, and session handoff so a fresh AI session can continue where the last one stopped.

#### Skills

| Skill | Purpose | Example |
|-------|---------|---------|
| [`/ak-meta:discover`](docs/skills/ak-meta/discover.md) | Generate and evaluate improvement ideas with adversarial filtering | `/ak-meta:discover blog content Q3` |
| [`/ak-meta:changelog`](docs/skills/ak-meta/changelog.md) | Update CHANGELOG.md with automatic version detection | `/ak-meta:changelog` |
| [`/ak-meta:handoff`](docs/skills/ak-meta/handoff.md) | Capture session state so the next AI session can continue | `/ak-meta:handoff continue with ABC-123` |
| [`/ak-meta:quality`](docs/skills/ak-meta/quality.md) | Assess plugin component quality with 8-dimension scoring | `/ak-meta:quality plugins/ak-git/` |

#### Agents

| Agent | Purpose |
|-------|---------|
| [quality-assessor](docs/agents/ak-meta/quality-assessor.md) | Expert quality scoring for skills and agents on 4 dimensions |
| [diagram-creator](docs/agents/ak-meta/diagram-creator.md) | Creates Mermaid diagrams for architecture, flows, ERDs, and interactions |

### ak-naming — Find and Screen Names

Finds names for a product, app, service or brand with you and screens them from cheap to expensive:
DNS, whois and RDAP for domains, North Data and the App Store, EUIPO eSearch for EU trade marks, a
web search and a language-risk checklist. Each round ends with at most three finalists next to the
current favourite, checked facts kept apart from estimates. A pre-screen, not legal clearance.

#### Skills

| Skill | Purpose | Example |
| --- | --- | --- |
| [`/ak-naming:find-name`](docs/skills/ak-naming/find-name.md) | Brief, generate candidates, run the check chain, report finalists with sources | `/ak-naming:find-name budgeting app for couples, Germany` |

#### Knowledge

| File | Content |
| --- | --- |
| check-chain.md | Every check step with command, status codes, eSearch snippet and traps, blocked sources, field data |
| language-risks.md | Vulgar forms, false friends, hidden words, reading and dictation traps, first names, brand echoes, vulgar substrings per language |
| second-opinion.md | Prompt template for a critical second opinion from another agent |
| round-brief.md | Brief for a subagent that generates and pre-checks 100 to 200 names per round |

### ak-mods — Mod Switcher

A mod changes Claude Code's own interface (a band segment, a pane, a status entry, a slash
command). `ak-mods` adds a **Mods** pane that turns each AgentKit mod on or off for the current
chat, and draws one band above the prompt that all switched-on mods share, on the terminal and the
desktop app.
Requires Claude Code 2.1.309 or later (hooks-module support).

#### Commands

| Command | Purpose | Example |
|---------|---------|---------|
| [`/ak-mods`](docs/mods/ak-mods/switcher.md) | Open or close the Mods pane: ○ Off / ● On, ☆ / ★ Standard, a triangle for details and ↑ / ↓ to reorder per mod; the band's `mods` button does the same | `/ak-mods` |
| [`/ak-mods theme`](docs/mods/ak-mods/switcher.md#theme) | Pick the theme of the pane and the band for every chat: `standard` or `compact`; without a name it lists them | `/ak-mods theme compact` |

See [Mods](docs/mods/) for how switches behave and
[Writing an AgentKit mod](docs/mods/writing-a-mod.md) for the contract a mod follows.

### ak-keepwarm — Keep the Prompt Cache Warm

A mod (needs `ak-mods`, installed with it) that keeps the chat's prompt cache warm. Its segment in
the shared band above the prompt shows how long the cache stays warm; `/keepwarm` sends a small
ping shortly before it expires. Based on Cache Keeper by Nate Herk (MIT).

#### Commands

| Command | Purpose | Example |
|---------|---------|---------|
| [`/keepwarm`](docs/mods/ak-keepwarm/keepwarm.md) | Keep the cache warm for 4 hours (or a span of your own, or always), or turn it off | `/keepwarm 90m`, `/keepwarm always`, `/keepwarm off` |

### ak-session-id — Copy the Session Id

A mod (needs `ak-mods`, installed with it) that copies this session's id, so an agent in another
session can be told which one is meant: session names are not unique, the id is. Its segment in the
shared band above the prompt shows the id's end; a press on it copies the id, or a **copy** button
on the terminal. In the desktop app it copies the `local_…` id the session tools address.

#### Commands

| Command | Purpose | Example |
|---------|---------|---------|
| [`/session-id`](docs/mods/ak-session-id/session-id.md) | Copy this session's id, or the engine id | `/session-id`, `/session-id engine` |

### ak-showcase — Style Guide for Mods

A mod (needs `ak-mods`, installed with it) that opens a pane with every element, prop and variant a
hooks module can draw: text, colours, spacing, layout, hover, buttons, forms, content, graphics,
the band segment and feedback. Each sample names the code that draws it, each section what does not
exist. The controls only record that they were used; they trigger nothing.

#### Commands

| Command | Purpose | Example |
|---------|---------|---------|
| [`/showcase`](docs/mods/ak-showcase/showcase.md) | Open the style guide pane, or set the demo segment's tone | `/showcase`, `/showcase tone warn` |

### ak-usage — Context and Rate Limit at a Glance

A mod (needs `ak-mods`, installed with it) that shows one compact segment in the shared band above
the prompt: how full this session's context is and how much of the account's 5-hour limit is used,
every session counted, a bar of five cells each (`ctx ▬▬▬▬▬  5h ▬▬▬▬▬`, the empty cells dim). The
7-day window joins from 75 %; from there a window shows when it resets, and past 90 % a toast says
so once. See
[Usage](docs/mods/ak-usage/usage.md).

### ak-ci — CI for the Merge or Pull Request at a Glance

A mod (needs `ak-mods`, installed with it, and a logged-in `glab` for GitLab or `gh` for GitHub)
that shows one segment in the shared band above the prompt: the open merge request or pull request
of the current branch and its head pipeline or checks (on GitHub, without a pull request, those of
the pushed branch tip), and of the branches the chat pushed from other worktrees (`+1` beside it), running with a ring of its finished jobs, the time so far and an estimate
(`!12 4/7 3:12/~5m`), failed with the first failed job, or green with its duration. A toast says
when it settles. See
[CI](docs/mods/ak-ci/ci.md).

| Command | Purpose | Example |
|---------|---------|---------|
| [`/ci-open`](docs/mods/ak-ci/ci.md#commands) | Open the merge or pull request (or the branch tip's commit) in the browser | `/ci-open` |
| [`/ci-errors`](docs/mods/ak-ci/ci.md#commands) | Put an excerpt of the failed job's log in the prompt box | `/ci-errors` |
| [`/ci-link`](docs/mods/ak-ci/ci.md#commands) | Copy the address `/ci-open` would open | `/ci-link` |

### ak-pause — Breaks at a Glance

A mod (needs `ak-mods`, installed with it) that shows one segment in the shared band above the
prompt: how long you have worked without a break, in a colour that rises toward the block's end
(`52 min am Stück`), counted across every session. On macOS any mouse or keyboard input counts, in
any app; on Linux and Windows only what you do in Claude: a prompt sent or typing in the prompt box.
Ten minutes without input count as a break; block and break length are set for every session in
the Mods pane or with `/pause-set`. After 45 minutes a water hint joins,
with a button to clear it; from 22:00 a dim `Feierabend?`. Once a block it nudges at a quiet
moment: a toast after a turn from 60 minutes, or a notification while Claude has been working for
3 minutes from 50. Nothing of it reaches Claude's context. See
[Break](docs/mods/ak-pause/pause.md).

### ak-skills — Skills Used in the Session

A mod (needs `ak-mods`, installed with it) that counts every skill typed as `/name` or run by
Claude through the Skill tool, and shows them live in a pane: how often each was used, when last,
and which ones the current prompt used. Skills a hook injects on its own and subagent preloads are
not seen. The band shows the mod only when you turn that on, in the pane or
the Mods pane. See [Skills](docs/mods/ak-skills/skills.md).

| Command | What it does | Example |
| --------- | --------- | --------- |
| [`/skill-log`](docs/mods/ak-skills/skills.md#commands) | Open or close the pane; put the mod in the band or take it out | `/skill-log`, `/skill-log band on` |

### ak-todo — Tasks and Notes for the Session

A mod (needs `ak-mods`, installed with it) that keeps one list of tasks and notes per session, which
you and Claude both read and write. Add what comes up on the side with `/todo <text>`, `/note <text>`,
from the pane, or from text you selected in the chat, also while Claude works: nothing interrupts
its turn. Claude reads the list with every prompt, adds tasks for what it sets aside, may change your
entries but never removes them, and asks before it starts on a task; **Do now** or a request to work
through the list starts it. The list comes back when you reopen the session; `/clear` starts a new
one. A switch, off by default, lets a small model add open items from Claude's answers. See
[Todo](docs/mods/ak-todo/todo.md).

| Command | What it does | Example |
| --------- | --------- | --------- |
| [`/todo`](docs/mods/ak-todo/todo.md#commands) | Add a task, or open the pane; change entries by number | `/todo Fix login`, `/todo done T2` |
| [`/note`](docs/mods/ak-todo/todo.md#commands) | Add a note Claude keeps in mind | `/note API runs on port 3000` |

### ak-notifications — macOS Notifications

Platform-specific notification hooks for Claude Code.

#### Hooks

| Hook | Trigger | Action |
|------|---------|--------|
| [Done sound](docs/hooks/ak-notifications/notification-hooks.md) | Reply finished | Plays Tink.aiff sound |
| [Sound alert](docs/hooks/ak-notifications/notification-hooks.md) | Permission prompt | Plays Glass.aiff sound |
| [Desktop banner](docs/hooks/ak-notifications/notification-hooks.md) | Idle prompt | Shows macOS notification |

### ak-react — React & Next.js Development

React and Next.js development with Vercel Engineering best practices
and automated code quality scanning.

#### Skills

| Skill | Purpose | Example |
|-------|---------|---------|
| [`/ak-react:react-best-practices`](docs/skills/ak-react/react-best-practices.md) | React/Next.js performance optimization (65 rules from Vercel Engineering) | `/ak-react:react-best-practices` |
| [`/ak-react:react-doctor`](docs/skills/ak-react/react-doctor.md) | Scan React codebase for security, performance, and architecture issues | `/ak-react:react-doctor` |

### ak-review — Quality Assurance

Automated code review, task completion workflow, structured review
dimensions, and file validation hooks with markdown formatting.

#### Skills

| Skill | Purpose | Example |
|-------|---------|---------|
| [`/ak-review:coderabbit`](docs/skills/ak-review/coderabbit.md) | Run CodeRabbit review on uncommitted or staged changes | `/ak-review:coderabbit` |
| [`/ak-review:finalize`](docs/skills/ak-review/finalize.md) | Run the task completion workflow (format, simplify, review) | `/ak-review:finalize` |
| [`/ak-review:workflow`](docs/skills/ak-review/workflow.md) | Generate or audit a task completion workflow | `/ak-review:workflow --audit` |
| [`/ak-review:deps`](docs/skills/ak-review/deps.md) | Generate or audit a project-specific dependency update skill | `/ak-review:deps --audit` |
| [`/ak-review:delegate`](docs/skills/ak-review/delegate.md) | Generate a self-contained code-review prompt for a foreign agent | `/ak-review:delegate --type uncommitted` |
| [`/ak-review:advise`](docs/skills/ak-review/advise.md) | Validate a foreign agent's review findings against the code | `/ak-review:advise --in findings.json` |
| [`/ak-review:explain`](docs/skills/ak-review/explain.md) | Explain a code snippet's purpose, mechanics, and notable patterns | `/ak-review:explain [code snippet]` |
| [`/ak-review:explain-mr`](docs/skills/ak-review/explain-mr.md) | Walk through a merge request or pull request as an interactive learning unit | `/ak-review:explain-mr [MR/PR URL]` |
| [`/ak-review:execute`](docs/skills/ak-review/execute.md) | Run delegate → external agent → advise → fix, unattended | `/ak-review:execute --type uncommitted` |
| [`/ak-review:setup`](docs/skills/ak-review/setup.md) | Show or change the execute skill's tool/model configuration | `/ak-review:setup --show` |

#### Hooks

| Hook | Trigger | Action |
|------|---------|--------|
| [markdown-format](docs/hooks/ak-review/validation-hooks.md) | After Write/Edit | Auto-formats .md files via markdownlint-cli2 |
| [json-validate](docs/hooks/ak-review/validation-hooks.md) | After Write/Edit | Validates JSON syntax |
| [shellcheck-validate](docs/hooks/ak-review/validation-hooks.md) | After Write/Edit | Lints shell scripts via ShellCheck |
| [skill-suggestions](docs/hooks/ak-review/validation-hooks.md) | After Write/Edit | Suggests relevant AgentKit skills |

#### Knowledge

| File | Content |
|------|---------|
| review-dimensions.md | 5 review dimensions with checklists — Security, Performance, Architecture, Testing, Accessibility |
| wcag-audit-patterns.md | Comprehensive WCAG 2.2 audit — 60+ criteria, remediation patterns, automated testing |
| dependency-update-methodology.md | Transferable dependency-update rules — baseline as numbers, tiering, verify-instead-of-assume, pinning, couplings |
| project-tooling-detection.md | Shared manifest, config-file and lockfile signals used by `workflow` and `deps` |

### ak-security — Security Guidelines

Security guidelines for writing secure code, LLM applications, and
static analysis scanning.

#### Skills

| Skill | Purpose | Example |
|-------|---------|---------|
| [`/ak-security:code-security`](docs/skills/ak-security/code-security.md) | OWASP Top 10 security guidelines for 15+ languages | `/ak-security:code-security` |
| [`/ak-security:llm-security`](docs/skills/ak-security/llm-security.md) | OWASP Top 10 for LLM Applications security rules | `/ak-security:llm-security` |
| [`/ak-security:semgrep`](docs/skills/ak-security/semgrep.md) | Semgrep static analysis scanning and custom rule creation | `/ak-security:semgrep` |

### ak-writing — Prose Quality

Finds and removes the patterns that make readers recognize text as AI-generated, in German and
English, without losing facts or changing the strength of a claim. Adapted from
[unslop_ai](https://github.com/jlwin/unslop_ai) (MIT). A second skill writes German technical docs
short and unambiguous, loosely based on ASD-STE100.

#### Skills

| Skill | Purpose | Example |
|-------|---------|---------|
| [`/ak-writing:unslop`](docs/skills/ak-writing/unslop.md) | Check, rewrite, or edit prose against AI-slop patterns with register profiles for docs, email, blog, social, academic, and slides | `/ak-writing:unslop --check README.md` |
| [`/ak-writing:clear-docs-de`](docs/skills/ak-writing/clear-docs-de.md) | Write or rewrite German technical docs by fixed rules: short sentences, active voice, term table, no invented facts; Confluence pages keep their macros | `/ak-writing:clear-docs-de --rewrite docs/setup.md` |

#### Knowledge

| File | Content |
|------|---------|
| word-lists.md | German and English vocabulary in three tiers, stock phrases, stretched verbs, leak artifacts, microformats |
| pattern-catalog.md | Before/after examples for 31 pattern families, German special cases included |
| clear-docs-rules-de.md | German writing rules with before/after examples for `clear-docs-de`, and what its check script checks |
| clear-docs-confluence.md | Rewriting a Confluence page with its macros, images and `macro-id`s kept |

## Recommended Tools

### Semgrep — Security Scanning

The `ak-security` plugin includes three security skills (`code-security`,
`llm-security`, `semgrep`) that teach AI agents to write and review secure
code. The `code-security` and `llm-security` skills work without external
dependencies — the agent uses the included OWASP knowledge directly.

For the `semgrep` skill, we recommend additionally installing **Semgrep CLI**
and the **Semgrep MCP Server** for automated static analysis scanning:

```bash
# Install Semgrep CLI
brew install semgrep          # or: python3 -m pip install semgrep
```

The [Semgrep MCP Server](https://github.com/semgrep/semgrep/tree/develop/cli/src/semgrep/mcp) provides tools like
`semgrep_scan` and `semgrep_findings` to the AI agent:

- **Claude Code**: Run `/plugin`, search for "Semgrep" in the Discover tab, and install

> **Note:** Semgrep is optional. The security skills work without it — the
> agent reviews code using the OWASP rules without automated scanning.

## Recommended Plugins

Official Claude Code plugins that work well with AgentKit. Install
via `/plugin` in Claude Code:

| Plugin | Description |
|--------|-------------|
| [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp) | Browser automation, screenshots, and DevTools access. Requires Node.js v20.19+ and Chrome. |
| [Superpowers Extended](https://github.com/obra/superpowers) | Agentic skills framework with task management and structured development methodology. |

## Previous Version

The pre-plugin architecture (v6.x, `install.sh`-based) is archived at [redpop/claude-code-toolkit-legacy](https://github.com/redpop/claude-code-toolkit-legacy).

## License

MIT
