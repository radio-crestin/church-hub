import { listSavedConsoles } from './listSavedConsoles'
import type { SavedConsole } from './types'
import { upsertSavedConsole } from './upsertSavedConsole'
import type { ConsoleAddress } from '../types'

const sameAddress = (a: ConsoleAddress, b: ConsoleAddress) =>
  a.kind === b.kind && a.host === b.host && a.port === b.port

/** The saved console at this address, saved now if it wasn't. */
export function rememberConsole(
  address: ConsoleAddress,
  name?: string,
): SavedConsole {
  const known = listSavedConsoles().find((c) => sameAddress(c, address))
  return known ?? upsertSavedConsole({ ...address, name })
}
