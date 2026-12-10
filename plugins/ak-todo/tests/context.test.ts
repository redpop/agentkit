import { expect, test } from 'claude-code/testing'

import { joinNotes, listContext, unsent } from '../hooks/context'
import { add, emptyList, update } from '../hooks/list'
import type { Changed, Failure } from '../hooks/list'

const ok = (result: Changed | Failure): Changed => {
  if ('error' in result) throw new Error(result.error)

  return result
}

test('empty list renders nothing', () => {
  expect(listContext(emptyList(1))).toBeUndefined()
})

test('renders ref, id, status and owner per line', () => {
  let list = ok(add(emptyList(1), { kind: 'task', text: 'Fix login', owner: 'user' }, 1)).list
  list = ok(add(list, { kind: 'note', text: 'Uses port 3000', owner: 'claude' }, 1)).list
  list = ok(add(list, { kind: 'task', text: 'Later thing', owner: 'claude' }, 1)).list
  list = ok(update(list, 3, { isDeferred: true }, 1)).list
  expect(listContext(list)).toBe(
    ['Session list (ak-todo) — reference only: start a task only when the user asks; do not interrupt current work for a new entry; add work you set aside as a task with the todo tool; when a piece of work is done and tasks are open, name them and ask whether to continue; to the user, name an entry by its number as shown and its text (T1 Fix login), as ids are for the todo tool only:', '[T1 id=1 open, user] Fix login', '[T2 id=3 open, deferred, claude] Later thing', '[N1 id=2 note, claude] Uses port 3000'].join('\n'),
  )
})

test('joinNotes of nothing is undefined', () => {
  expect(joinNotes([])).toBeUndefined()
  expect(joinNotes(['a', 'b'])).toBe('List changes by the user (for reference, not a request):\n- a\n- b')
})

test('unsent keeps the notes added after the prompt was sent, also when the cap dropped some', () => {
  expect(unsent(['a', 'b', 'c'], ['a', 'b'])).toEqual(['c'])
  expect(unsent(['b', 'c', 'd'], ['a', 'b'])).toEqual(['c', 'd'])
  expect(unsent(['x'], ['a', 'b'])).toEqual(['x'])
  expect(unsent(['a', 'b'], ['a', 'b'])).toEqual([])
})
