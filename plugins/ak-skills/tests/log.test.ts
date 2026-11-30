import { expect, test } from 'claude-code/testing'

import { shortName } from '../hooks/view'

import { emptyLog, endTurn, isActive, notePrompt, parseLog, parseSettings, pluginOf, recordSkill, startTurn, total } from '../hooks/log'

const T = 1_000

test('counts each skill, keeps the last used first and stamps the current turn', () => {
  let log = startTurn(emptyLog('c1'), T)
  log = recordSkill(log, 'alpha', T, 'demo-plugin')
  log = recordSkill(log, 'beta', T + 1)
  log = startTurn(endTurn(log), T)
  log = recordSkill(log, 'alpha', T + 2)
  expect(log.skills.map(row => [row.name, row.count, row.prompt])).toEqual([
    ['alpha', 2, 2],
    ['beta', 1, 1],
  ])
  expect(log.skills[0]?.origin).toBe('demo-plugin')
  expect(total(log)).toBe(3)
  expect(log.skills.map(row => isActive(log, row))).toEqual([true, false])
})

test('a skill expanded between turns counts for the turn about to start', () => {
  const ended = endTurn(startTurn(emptyLog('c1'), T))
  const log = recordSkill(ended, 'alpha', T)
  expect(isActive(log, log.skills[0]!)).toBe(false)
  const started = startTurn(log, T)
  expect(isActive(started, started.skills[0]!)).toBe(true)
  expect(isActive(startTurn(endTurn(started), T), started.skills[0]!)).toBe(false)
  expect(endTurn(ended)).toBe(ended)
})

test('another conversation or a bad shape reads as an empty log, bad rows are dropped', () => {
  const log = recordSkill(emptyLog('c1'), 'alpha', T)
  expect(parseLog(log, 'c2')).toEqual(emptyLog('c2'))
  expect(parseLog('nope', 'c1')).toEqual(emptyLog('c1'))
  expect(parseLog({ ...log, skills: [{ name: 1 }, ...log.skills] }, 'c1').skills).toEqual(log.skills)
})

test('a kept slash command counts when the next turn starts, and another prompt drops it', () => {
  const kept = notePrompt(emptyLog('c1'), { name: 'alpha', origin: 'user' })
  const started = startTurn(kept, T)
  expect(started.pending).toBeUndefined()
  expect(started.skills).toEqual([{ name: 'alpha', count: 1, last: T, prompt: 1, origin: 'user' }])
  expect(isActive(started, started.skills[0]!)).toBe(true)
  expect(startTurn(notePrompt(kept, undefined), T).skills).toEqual([])
  const empty = emptyLog('c1')
  expect(notePrompt(empty, undefined)).toBe(empty)
  expect(parseLog(kept, 'c1').pending).toEqual({ name: 'alpha', origin: 'user' })
})

test('reads the plugin from a skill name', () => {
  expect(pluginOf('demo:alpha')).toBe('demo')
  expect(pluginOf('alpha')).toBeUndefined()
  expect(pluginOf(':alpha')).toBeUndefined()
})

test('the band setting is off unless stored as on', () => {
  expect(parseSettings(undefined)).toEqual({ isInBand: false })
  expect(parseSettings({ isInBand: 'yes' })).toEqual({ isInBand: false })
  expect(parseSettings({ isInBand: true })).toEqual({ isInBand: true })
})

test('the band names a skill without its plugin', () => {
  expect(shortName('demo:alpha')).toBe('alpha')
  expect(shortName('alpha')).toBe('alpha')
  expect(shortName('demo:')).toBe('demo:')
})

test('every use stays counted, however many skills the session uses', () => {
  let log = startTurn(emptyLog('c1'), T)
  log = recordSkill(log, 'alpha', T)
  for (let i = 0; i < 250; i++) log = recordSkill(log, `skill-${i}`, T)
  log = recordSkill(log, 'alpha', T)
  expect(log.skills).toHaveLength(251)
  expect(log.skills[0]).toMatchObject({ name: 'alpha', count: 2 })
  expect(total(log)).toBe(252)
})
