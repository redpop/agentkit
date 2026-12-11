/**
 * A worktree of the repository that this chat pushed a branch from, other than the session's own
 * directory: `cwd` is where its change is read, `touched` when it was last pushed (ms).
 */
export type Tracked = { cwd: string; branch: string; touched: number }

declare module 'claude-code' {
  interface PluginState {
    'ak-ci': {
      /** The places this chat pushed from, newest last; kept with the conversation. */
      tracked: Tracked[]
    }
  }
}
