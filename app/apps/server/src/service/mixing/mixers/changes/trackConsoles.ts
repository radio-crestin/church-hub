import { randomUUID } from 'node:crypto'

import { consoleValues } from './consoleValues'
import { logMixerChanges, type MixerWrite } from './logMixerChanges'
import { mixerTarget } from './mixerTarget'
import type { MixerWriter } from './types'
import { listSavedConsoles } from '../../consoles/listSavedConsoles'
import type { SavedConsole } from '../../consoles/types'

const saved = (value: SavedConsole | undefined) =>
  value ? JSON.stringify(value) : ''

/** What is different on one console: added or removed as a whole, else each setting. */
function differences(
  before: SavedConsole | undefined,
  after: SavedConsole | undefined,
): MixerWrite[] {
  const named = after ?? before
  if (!named) return []
  const target = mixerTarget({
    kind: 'console',
    id: named.id,
    name: before?.name ?? named.name,
  })
  if (!before || !after) {
    return [
      { target, param: 'saved', before: saved(before), after: saved(after) },
    ]
  }
  const [was, is] = [consoleValues(before), consoleValues(after)]
  return Object.keys(is)
    .filter((param) => was[param] !== is[param])
    .map((param) => ({
      target,
      param,
      before: was[param] ?? '',
      after: is[param] ?? '',
    }))
}

/** Runs a change of the saved consoles and logs what it made of them (added, set up, removed) as one group, to undo as one. */
export async function trackConsoles<T>(
  writer: MixerWriter,
  change: () => T | Promise<T>,
): Promise<T> {
  const before = new Map(listSavedConsoles().map((c) => [c.id, c]))
  const result = await change()
  const after = new Map(listSavedConsoles().map((c) => [c.id, c]))
  const ids = new Set([...before.keys(), ...after.keys()])
  logMixerChanges(
    { ...writer, groupId: randomUUID() },
    [...ids].flatMap((id) => differences(before.get(id), after.get(id))),
  )
  return result
}
