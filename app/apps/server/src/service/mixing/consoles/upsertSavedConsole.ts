import { randomUUID } from 'node:crypto'

import { listSavedConsoles } from './listSavedConsoles'
import type { SavedConsole } from './types'
import { writeSavedConsoles } from './writeSavedConsoles'
import { MixingInputError } from '../console/mixingErrors'

const DEFAULT_NAMES = {
  x32: 'X32',
  xair: 'X Air',
  wing: 'WING',
  practice: 'Practice mixer',
}

/** Adds a console (no id) or changes a saved one; returns it as saved. */
export function upsertSavedConsole(
  input: Omit<SavedConsole, 'id' | 'name'> & { id?: string; name?: string },
): SavedConsole {
  const consoles = listSavedConsoles()
  const name = input.name?.trim() || DEFAULT_NAMES[input.kind]
  if (input.id === undefined) {
    const added: SavedConsole = { ...input, id: randomUUID(), name }
    writeSavedConsoles([...consoles, added])
    return added
  }
  const index = consoles.findIndex((c) => c.id === input.id)
  if (index === -1) throw new MixingInputError('No such console')
  const saved: SavedConsole = { ...input, id: input.id, name }
  consoles[index] = saved
  writeSavedConsoles(consoles)
  return saved
}
