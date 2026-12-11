// What a Bash call tells about the changes this chat moved: whether it may have moved one, which
// branches a push named, and in which worktree each of them is checked out. Plain functions over
// text, no `$`: the hooks module feeds them the call's output and git's answers.

import { ANSI } from './joblog'

/**
 * The Bash commands after which the branch or its checks may have changed: a checkout, switch or
 * push, also run in another directory through `git -C <path>`, and a new merge or pull request.
 */
export const MOVES = /\bgit\s+(?:-C\s+(?:"[^"]*"|'[^']*'|\S+)\s+)*(?:checkout|switch|push)\b|\bglab\s+mr\s+create\b|\bgh\s+pr\s+create\b/

// One ref line of `git push`: a flag (` `, `+`, `*`, `-`, `!`, `=`), the summary, then
// `from -> to`. Only an update, a forced update or a new branch counts: a rejected, deleted or
// up-to-date ref moved nothing, and a tag is no branch.
const REF = /^\s*([ +*])\s*(?:\[new branch\]|[0-9a-f]+\.\.\.?[0-9a-f]+)\s+(\S+)\s+->\s+(\S+)/

/**
 * The local branches a push named (`from` of `from -> to`, so a renamed push finds its worktree;
 * `to` where `from` is `HEAD`), each once and in order. Git writes these lines to stderr; progress
 * lines it ends with `\r` are split off.
 */
export function pushedBranches(output: string): string[] {
  const found: string[] = []
  for (const line of output.replace(ANSI, '').split(/\r?\n|\r/)) {
    const ref = REF.exec(line)
    const branch = ref?.[2] === 'HEAD' ? ref[3] : ref?.[2]
    if (branch !== undefined && !found.includes(branch)) found.push(branch)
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
