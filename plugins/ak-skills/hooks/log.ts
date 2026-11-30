import type { Pending, SkillLog, SkillRow } from '../types'

export type { Pending, SkillLog, SkillRow }

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** An empty log for one conversation. */
export const emptyLog = (conversation: string): SkillLog => ({ v: 1, conversation, prompt: 0, isRunning: false, skills: [] })

const parseSkill = (value: unknown): SkillRow | undefined => {
  if (!isRecord(value)) return undefined
  const { name, count, last, prompt, origin } = value
  if (typeof name !== 'string' || typeof count !== 'number' || typeof last !== 'number' || typeof prompt !== 'number') return undefined

  return { name, count, last, prompt, ...(typeof origin === 'string' ? { origin } : {}) }
}

const parsePending = (value: unknown): Pending | undefined => {
  if (!isRecord(value) || typeof value.name !== 'string') return undefined

  return { name: value.name, ...(typeof value.origin === 'string' ? { origin: value.origin } : {}) }
}

/**
 * The log `value` holds for `conversation`: empty when it holds none, has a bad shape, or belongs
 * to another conversation (a /clear or a resume moved on). Rows of a bad shape are dropped alone.
 */
export const parseLog = (value: unknown, conversation: string): SkillLog => {
  if (!isRecord(value) || value.v !== 1 || value.conversation !== conversation || typeof value.prompt !== 'number') return emptyLog(conversation)
  const skills = Array.isArray(value.skills) ? value.skills.map(parseSkill).filter((row): row is SkillRow => row !== undefined) : []
  const pending = parsePending(value.pending)

  return { v: 1, conversation, prompt: value.prompt, isRunning: value.isRunning === true, skills, ...(pending ? { pending } : {}) }
}

/** One use of skill `name` at `now`, stamped with the running turn, else with the turn about to start. */
export const recordSkill = (log: SkillLog, name: string, now: number, origin?: string): SkillLog => {
  const found = log.skills.find(row => row.name === name)
  const row: SkillRow = {
    name,
    count: (found?.count ?? 0) + 1,
    last: now,
    prompt: log.isRunning ? log.prompt : log.prompt + 1,
    ...(origin !== undefined ? { origin } : found?.origin !== undefined ? { origin: found.origin } : {}),
  }

  // No cap: one row per distinct skill, so the installed skills bound the list, and every use stays
  // counted.
  return { ...log, skills: [row, ...log.skills.filter(other => other.name !== name)] }
}

/**
 * A prompt entered: a slash command that may be a skill is kept until its turn starts; any other
 * prompt drops what was kept, so a command that starts no turn (a mod's, such as /skill-log) never
 * counts. Answers the log unchanged (the same object) when there is nothing to change.
 */
export const notePrompt = (log: SkillLog, pending: Pending | undefined): SkillLog => {
  if (pending !== undefined) return { ...log, pending }
  if (log.pending === undefined) return log
  const { pending: _dropped, ...rest } = log

  return rest
}

/**
 * A turn of the main conversation starts: the skills stamped with it are this prompt's. A skill
 * typed as `/name` that its prompt kept counts now, for this turn.
 */
export const startTurn = (log: SkillLog, now: number): SkillLog => {
  const { pending, ...rest } = log
  const started: SkillLog = { ...rest, prompt: log.prompt + 1, isRunning: true }

  return pending === undefined ? started : recordSkill(started, pending.name, now, pending.origin)
}

/** The turn ended. Answers the log unchanged (the same object) when no turn was running. */
export const endTurn = (log: SkillLog): SkillLog => (log.isRunning ? { ...log, isRunning: false } : log)

/** How many skill uses the log counts in all. */
export const total = (log: SkillLog): number => log.skills.reduce((sum, row) => sum + row.count, 0)

/** Whether `row` was used in the current turn. */
export const isActive = (log: SkillLog, row: SkillRow): boolean => log.prompt > 0 && row.prompt === log.prompt

/** The plugin a skill's name carries (`plugin:skill`), if any. */
export const pluginOf = (name: string): string | undefined => {
  const at = name.indexOf(':')

  return at > 0 ? name.slice(0, at) : undefined
}

/** Settings kept across sessions. */
export type Settings = { isInBand: boolean }

/** The settings `value` holds; the defaults for any other shape. */
export const parseSettings = (value: unknown): Settings => ({ isInBand: isRecord(value) && value.isInBand === true })
