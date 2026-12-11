// What a Bash call tells about the changes this chat moved: whether it may have moved one, which
// branches a push named, and in which worktree each of them is checked out. Plain functions over
// text, no `$`: the hooks module feeds them the call's output and git's answers.

import { ANSI } from './joblog'

/**
 * The Bash commands after which the branch or its checks may have changed: a checkout, switch or
 * push, also run in another directory through `git -C <path>`, and a new merge or pull request.
 */
export const MOVES = /\bgit\s+(?:-C\s+(?:"[^"]*"|'[^']*'|(?:\\\s|\S)+)\s+)*(?:checkout|switch|push)\b|\bglab\s+mr\s+create\b|\bgh\s+pr\s+create\b/

// One ref line of `git push`: a flag (` `, `+`, `*`, `-`, `!`, `=`), the summary, then
// `from -> to`. Only an update, a forced update or a new branch counts: a rejected, deleted or
// up-to-date ref moved nothing, and a tag is no branch.
const REF = /^\s*([ +*])\s*(?:\[new branch\]|[0-9a-f]+\.\.\.?[0-9a-f]+)\s+(\S+)\s+->\s+(\S+)/

// One `-C <path>` argument: quoted, or with backslash-escaped spaces.
const DIR_ARG = /-C\s+(?:"([^"]*)"|'([^']*)'|((?:\\\s|\S)+))/g
// A git call that runs a checkout, switch or push in another directory.
const IN_DIR = /\bgit\s+(?:-C\s+(?:"[^"]*"|'[^']*'|(?:\\\s|\S)+)\s+)+(?:checkout|switch|push)\b/

/**
 * The directory `git -C` ran a checkout, switch or push in; undefined without one. Only that git
 * call's own `-C` counts, the last one when it names several.
 */
export function pushDir(command: string): string | undefined {
  const call = IN_DIR.exec(command)?.[0]
  const last = call === undefined ? undefined : [...call.matchAll(DIR_ARG)].at(-1)
  if (last === undefined) return undefined

  return last[1] ?? last[2] ?? last[3]?.replace(/\\(\s)/g, '$1')
}

/**
 * Each ref a push moved as `from -> to`, in order: the local name and the remote's, `from` being
 * `HEAD` where the push named no branch.
 */
export function pushedRefs(output: string): { from: string; to: string }[] {
  const found: { from: string; to: string }[] = []
  for (const line of output.replace(ANSI, '').split(/\r?\n|\r/)) {
    const ref = REF.exec(line)
    if (ref?.[2] !== undefined && ref[3] !== undefined && !found.some(one => one.from === ref[2] && one.to === ref[3])) {
      found.push({ from: ref[2], to: ref[3] })
    }
  }

  return found
}

/**
 * The local branches a push named (`from` of `from -> to`, so a renamed push finds its worktree;
 * `to` where `from` is `HEAD`), each once and in order. Git writes these lines to stderr; progress
 * lines it ends with `\r` are split off.
 */
export function pushedBranches(output: string): string[] {
  const found: string[] = []
  for (const { from, to } of pushedRefs(output)) {
    const branch = from === 'HEAD' ? to : from
    if (!found.includes(branch)) found.push(branch)
  }

  return found
}

/**
 * The worktrees `git worktree list --porcelain` names, each with its checked-out branch (none when
 * detached). One git marks prunable, its directory deleted without git, is gone.
 */
export function worktrees(porcelain: string): { path: string; branch?: string }[] {
  return porcelain.split(/\n\s*\n/).flatMap(block => {
    const lines = block.split('\n')
    const path = lines.find(line => line.startsWith('worktree '))?.slice('worktree '.length)
    if (path === undefined || lines.some(line => line.startsWith('prunable'))) return []
    const branch = lines.find(line => line.startsWith('branch refs/heads/'))?.slice('branch refs/heads/'.length)

    return [{ path, ...(branch === undefined ? {} : { branch }) }]
  })
}

/** The directory of the worktree that has `branch` checked out; undefined when none has it. */
export function worktreeOf(porcelain: string, branch: string): string | undefined {
  return worktrees(porcelain).find(one => one.branch === branch)?.path
}
