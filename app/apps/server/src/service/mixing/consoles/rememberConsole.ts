import { listSavedConsoles } from './listSavedConsoles'
import { sameAddress } from './sameAddress'
import type { SavedConsole } from './types'
import { upsertSavedConsole } from './upsertSavedConsole'
import type { ConsoleAddress } from '../types'

/** The saved console at this address, saved now if it wasn't. */
export function rememberConsole(
  address: ConsoleAddress,
  name?: string,
): SavedConsole {
  const known = listSavedConsoles().find((c) => sameAddress(c, address))
  return known ?? upsertSavedConsole({ ...address, name })
}
