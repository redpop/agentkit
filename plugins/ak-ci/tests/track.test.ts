import { expect, test } from 'claude-code/testing'

import { MOVES, pushDir, pushedRefs, pushedBranches, worktreeOf } from '../hooks/track'

test('MOVES matches git -C path push', () => {
  expect(MOVES.test('git -C ../repo-release push -u origin HEAD')).toBe(true)
  expect(MOVES.test('git push origin feat/login')).toBe(true)
  expect(MOVES.test('glab mr create --fill')).toBe(true)
  expect(MOVES.test('git log')).toBe(false)
  expect(MOVES.test('glab mr list')).toBe(false)
})

test('pushedBranches reads every ref line', () => {
  const output = [
    'To gitlab.example.com:group/project.git',
    '   1a2b3c4..5d6e7f8  a -> a',
    ' * [new branch]      b -> b',
    ' + 1a2b3c4...5d6e7f8 c -> c (forced update)',
  ].join('\n')
  expect(pushedBranches(output)).toEqual(['a', 'b', 'c'])
})

test('pushedBranches reads HEAD -> branch', () => {
  expect(pushedBranches(' * [new branch]      HEAD -> claude/release')).toEqual(['claude/release'])
})

test('pushedBranches skips rejected and deleted refs', () => {
  const output = [' ! [rejected]        a -> a (non-fast-forward)', ' - [deleted]         b'].join('\n')
  expect(pushedBranches(output)).toEqual([])
})

test('pushedBranches ignores colour codes and carriage returns', () => {
  const output = 'Writing objects:  50% (1/2)\rWriting objects: 100% (2/2), done.\n\x1b[32m * [new branch]      claude/release -> claude/release\x1b[0m'
  expect(pushedBranches(output)).toEqual(['claude/release'])
})

test('pushedBranches names a branch once', () => {
  expect(pushedBranches('   1a2b3c4..5d6e7f8  a -> a\n   1a2b3c4..5d6e7f8  a -> a')).toEqual(['a'])
})

test('pushedBranches finds nothing in other output', () => {
  expect(pushedBranches('Everything up-to-date')).toEqual([])
  expect(pushedBranches('')).toEqual([])
})

const PORCELAIN = [
  'worktree /Users/you/repo',
  'HEAD 1a2b3c4d',
  'branch refs/heads/main',
  '',
  'worktree /Users/you/repo-release',
  'HEAD 5d6e7f8a',
  'branch refs/heads/claude/release',
  '',
  'worktree /Users/you/repo-detached',
  'HEAD 9a8b7c6d',
  'detached',
  '',
].join('\n')

test('worktreeOf finds the directory of a branch', () => {
  expect(worktreeOf(PORCELAIN, 'claude/release')).toBe('/Users/you/repo-release')
  expect(worktreeOf(PORCELAIN, 'main')).toBe('/Users/you/repo')
  expect(worktreeOf(PORCELAIN, 'unknown')).toBeUndefined()
  expect(worktreeOf(PORCELAIN, 'detached')).toBeUndefined()
})

test('MOVES matches git -C with a quoted path', () => {
  expect(MOVES.test('git -C "../my repo" push')).toBe(true)
  expect(MOVES.test("git -C '../my repo' push -u origin HEAD")).toBe(true)
})

test('pushedBranches skips a pushed tag', () => {
  expect(pushedBranches(' * [new tag]         v1 -> v1')).toEqual([])
})

test('pushedBranches names the local branch of a renamed push', () => {
  expect(pushedBranches(' * [new branch]      feature -> integration')).toEqual(['feature'])
  expect(pushedBranches('   1a2b3c4..5d6e7f8  HEAD -> claude/release')).toEqual(['claude/release'])
})

test('MOVES matches git -C with a backslash-escaped space', () => {
  expect(MOVES.test('git -C ../my\\ repo push')).toBe(true)
})

test('pushedRefs keeps both names, HEAD included', () => {
  expect(pushedRefs(' * [new branch]      HEAD -> integration')).toEqual([{ from: 'HEAD', to: 'integration' }])
})

test('pushDir names the directory a push ran in', () => {
  expect(pushDir('git -C ../repo-feature push origin HEAD:integration')).toBe('../repo-feature')
  expect(pushDir('git -C "../my repo" push')).toBe('../my repo')
  expect(pushDir("git -C '../my repo' push")).toBe('../my repo')
  expect(pushDir('git -C ../my\\ repo push')).toBe('../my repo')
  expect(pushDir('git push origin main')).toBeUndefined()
  expect(pushDir('grep -C 3 foo log.txt && git push')).toBeUndefined()
  expect(pushDir('git -C ../repo-feature push && grep -C 3 error log.txt')).toBe('../repo-feature')
})
