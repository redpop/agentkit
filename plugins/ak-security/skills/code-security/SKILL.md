---
name: code-security
description: >
  Security checklist for TypeScript web apps with React and Next.js. Use when writing or reviewing
  code that decides who may read or change data, Server Actions, Route Handlers, login and sessions,
  file uploads, server-side requests to a URL the user influences, a Content Security Policy, a
  GitHub Actions workflow, or a feature that hands untrusted text to an LLM.
---

# Code Security

A checklist for the mistakes that type checkers and linters do not see. It does not replace a scan or
a full review:

- `/security-review` reviews the changes on the current branch.
- The official `security-guidance` plugin checks each edit while Claude works.

`$ARGUMENTS` may name a file, a directory or a topic. Without it, check the code in context.

## How to use it

1. Find where data from outside enters: Server Actions, Route Handlers, `params`, `searchParams`,
   headers, cookies, webhooks, uploads, rows another user wrote, model output.
2. Follow each value to where it takes effect: a query, a file path, a URL, HTML, a shell, a tool call.
3. Go through the sections below that apply. Read the code before reporting; a pattern alone is no
   finding.
4. Report each finding with `file:line`, who can exploit it, what they gain, and the fix. Say which
   sections you did not check. When writing code instead of reviewing it, apply the rules directly.

## 1. Access control

The most common serious flaw, and invisible to pattern scanners: the code works, for everyone.

- **Check permission on the object, not only the login.** `getInvoice(id)` for any signed-in user
  hands out every invoice. Put the owner or tenant into the query itself:

  ```ts
  const invoice = await db.invoice.findFirst({ where: { id, tenantId: session.tenantId } })
  if (!invoice) notFound()
  ```

- Take user id, role and tenant from the verified session, never from the request body, a hidden field
  or `searchParams`.
- **Check next to the data**, in one server-only data access module. A check in `proxy.ts`
  (`middleware.ts` before Next.js 16), a layout or a page is good for redirects. It is not the
  guard: Server Actions and Route Handlers are entry points of their own.
- Pick writable fields one by one. `update({ data: body })` lets the caller set `role` or `ownerId`.
- Lists, exports, search, counts and file downloads need the same check as the detail page.
- Unguessable ids are no permission check.

## 2. Server Actions and Route Handlers

- Treat every exported function in a `'use server'` file as a public POST endpoint. Its TypeScript
  types do not exist at runtime: parse the arguments with a schema, then check login and permission
  inside the function.
- Keep helpers out of `'use server'` files, since each export can become an endpoint.
- Return only what the UI needs. The return value goes to the browser in full.
- Next.js compares `Origin` with `Host` for Server Actions. **Route Handlers get no such check**: with
  cookie login, verify `Origin` on every method that changes something. Never change state in a GET.
- List exact hosts in `serverActions.allowedOrigins`. A wildcard on a shared hosting domain admits
  strangers.
- Verify webhook signatures over the raw body (`await request.text()`) before parsing it, compare them
  with `crypto.timingSafeEqual`, and reject old timestamps.
- Limit the rate of login, password reset, mail sending, uploads and model calls.
- Send a general message to the client and log the detail on the server.

## 3. Server and client boundary

- Everything passed as a prop to a `'use client'` component is readable in the browser, rendered or
  not. Map records to a small object first; never pass a database row.
- `NEXT_PUBLIC_` values are compiled into the bundle. No secret gets that prefix.
- Put `import 'server-only'` into modules that read secrets or the database, so that a wrong import
  fails the build.
- Shared caches must not hold one user's data. `'use cache'`, `fetch` caching and CDN headers need the
  user or tenant in the key, or no caching at all.
- A secret that was ever committed or shipped in a bundle must be rotated. Deleting it is not enough.

## 4. HTML, scripts and headers

- React escapes text. It does not make these safe: `dangerouslySetInnerHTML`, `innerHTML` through a
  ref, Markdown rendered with raw HTML, and user-controlled `href` or `src`.
- Sanitize HTML with a maintained library such as DOMPurify at the moment of rendering. For links,
  parse with `new URL()` and allow only `https:`, `http:` and `mailto:`.
- JSON inside a `<script>` tag needs `<` replaced by `\u003c`; `JSON.stringify` alone lets
  `</script>` through.
- Redirect targets from the request (`?next=`) must be your own path. Resolve them with
  `new URL(next, origin)` and compare the `origin`; checking for a leading `/` lets `//evil.test`
  through.
- A CSP limits the damage of an XSS. With a nonce it forbids inline scripts but forces every page to
  render dynamically and rules out Partial Prerendering. Without one, Next.js needs
  `'unsafe-inline'`, which still leaves `object-src 'none'`, `base-uri 'self'` and `frame-ancestors`
  worth setting. Choose deliberately and name the trade-off.
- `postMessage`: check `event.origin` when receiving, name the target origin when sending.

## 5. Login, sessions and tokens

- Prefer the project's auth library over own code. Session cookies: `HttpOnly`, `Secure`,
  `SameSite=Lax` or stricter, the `__Host-` prefix where possible. No session token in
  `localStorage`.
- Issue a new session id at login. End sessions on the server at logout and password change.
- JWT: fix the accepted algorithm, verify signature, `exp`, `iss` and `aud`. Decoding is not verifying.
- Hash passwords with Argon2id, at least 19 MiB memory, 2 iterations, parallelism 1. Never with a plain
  SHA hash.
- Tokens and reset codes come from `crypto.randomBytes` or `crypto.randomUUID`, not `Math.random`.
  Store reset tokens hashed, single-use and short-lived.
- Answer login and reset requests the same way for known and unknown accounts.

## 6. Outgoing requests, files, queries

- **Requests to a URL the user influences (SSRF):** allow a list of hosts. If any host must work, resolve
  the name, refuse private, loopback and link-local addresses, and connect to exactly the address you
  checked. Either way, check every redirect target the same way or do not follow redirects.
- `images.remotePatterns`: name protocol, host and path. `hostname: '**'` turns the image optimizer into
  an open proxy. Leave `dangerouslyAllowSVG` and `dangerouslyAllowLocalIP` off.
- **SQL:** use the ORM or tagged templates that bind parameters. Check every `$queryRawUnsafe`,
  `sql.raw` and concatenated `ORDER BY`; column names come from a fixed list. In document databases,
  refuse objects where a string is expected.
- **Paths:** `path.join` does not contain `..`. Resolve the path and check that it stays below the base
  directory plus separator. Where users can create symlinks, compare the `fs.realpath` of both.
  Better, store files under a generated name.
- **Uploads:** limit the size, decide the type by content, serve them with
  `Content-Disposition: attachment` or from a separate domain. An SVG or HTML file on your own domain
  is an XSS.
- **Shell:** `execFile` with an argument array instead of `exec` with a string. A value that starts with
  `-` is still read as an option; put `--` in front of it.
- **Encryption:** AES-GCM from `node:crypto` with a fresh random IV for every message. No own scheme.

## 7. Dependencies and CI

- Commit the lockfile and install with `npm ci` or `--frozen-lockfile`. Read a new package's name twice:
  typos and invented names are how malicious packages get in.
- Keep install scripts off except for a reviewed list (default since npm 12 and pnpm 10), and hold back
  brand-new releases with `min-release-age` (npm) or `minimumReleaseAge` (pnpm).
- **For known vulnerabilities, look them up now**: `npm audit`, the framework's advisories, the GitHub
  Advisory Database. Do not answer from memory. React Server Components and Next.js had critical fixes
  in the past year.
- GitHub Actions: set `permissions:` to the minimum per workflow. Pin third-party actions to a full
  commit SHA of the project's own repository, or use the Actions lockfile.
- Never check out or run a pull request's code in `pull_request_target` or `workflow_run`: those jobs
  hold secrets and a write token.
- `${{ github.event.* }}` inside `run:` is a shell injection, since titles and branch names are free
  text. Pass the value through `env:` and quote the variable.
- Publish with OIDC instead of a stored token.

## 8. LLM and agent features

- **Everything the model reads can instruct it**: web pages, mails, tickets, file contents, tool results.
  A sentence in the system prompt does not prevent that. Limit what the model can do.
- One feature must not combine private data, untrusted text and a way to send data out. Remove one of
  the three, or put a person's confirmation before the last step.
- Tools check permission as the signed-in user, in code. The model's arguments are user input: parse
  them with a schema. Deleting, paying and sending need a confirmation that shows the actual values.
- Model output is untrusted when it reaches HTML, SQL, a shell or a URL; sections 4 and 6 apply. Rendered
  Markdown images are a leak: the image URL can carry data to a foreign host.
- Retrieval filters by the user's permissions in the query, not by asking the model to leave things out.
- No secrets in prompts. Assume that the system prompt can be read.
- Cap tokens, steps and cost per user. Install MCP servers and skills like dependencies: known source,
  fixed version, read first.

## Sources

Behaviour changes between versions; check it there when a finding depends on it.

- [Next.js data security](https://nextjs.org/docs/app/guides/data-security) and
  [CSP](https://nextjs.org/docs/app/guides/content-security-policy)
- [OWASP Top 10:2025](https://top10.owasp.org/2025/0x00_2025-Introduction/) and
  [Cheat Sheets](https://cheatsheetseries.owasp.org/)
- [OWASP Top 10 for LLM Applications](https://github.com/GenAI-Security-Project/GenAI-LLM-Top10)
- [GitHub Actions secure use](https://docs.github.com/en/actions/reference/security/secure-use)
