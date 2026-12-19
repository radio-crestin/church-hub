import { listSavedConsoles } from '../consoles/listSavedConsoles'
import { sameAddress } from '../consoles/sameAddress'
import type { SavedConsole } from '../consoles/types'
import { upsertSavedConsole } from '../consoles/upsertSavedConsole'
import type { ConsoleAddress } from '../types'

/** A practice console's own address: `practice`, else the first free `practice-2`, `practice-3`... (each keeps its own scene). */
function freePracticeAddress(address: ConsoleAddress): ConsoleAddress {
  const saved = listSavedConsoles()
  let n = 1
  let next = address
  while (saved.some((c) => sameAddress(c, next))) {
    n++
    next = { ...address, host: `practice-${n}` }
  }
  return next
}

/** Saves a console by its address, without connecting it; a second practice console is a mixer of its own. AI Mixing: device_add. */
export function addConsole(
  input: ConsoleAddress & { name?: string },
): SavedConsole {
  return upsertSavedConsole(
    input.kind === 'practice'
      ? { ...input, ...freePracticeAddress(input) }
      : input,
  )
}
