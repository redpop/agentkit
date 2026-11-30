/**
 * One skill this conversation used: how often, when last, and the prompt it was last expanded for.
 * `origin` names where it comes from: the plugin's name, else the engine's source word.
 */
export type SkillRow = { name: string; count: number; last: number; prompt: number; origin?: string }
/** A slash command that may be a skill, kept from its prompt until its turn starts. */
export type Pending = { name: string; origin?: string }
/**
 * One conversation's skill log. `prompt` counts the main conversation's turns, so a skill stamped
 * with the current one is marked as used for it; `isRunning` while one runs.
 */
export type SkillLog = { v: 1; conversation: string; prompt: number; isRunning: boolean; skills: SkillRow[]; pending?: Pending }

declare module 'claude-code' {
  interface PluginState {
    'ak-skills': {
      /** This conversation's log; read through `parseLog`, which drops another conversation's. */
      log: SkillLog
      /** Whether the band shows the mod, as set in this session; kept across sessions in `$.store`. */
      isInBand: boolean
      /** Whether the pane is open. */
      isPaneOpen: boolean
    }
  }
}
