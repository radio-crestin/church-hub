import { beginListen } from './beginListen'
import { listenStatusOf } from './listenStatusOf'
import type { Listener, ListenMode, ListenStatus } from './types'
import type { Permission } from '../../users'
import { inConsoleTurn } from '../changes/consoleTurn'

/** Listens to one strip on the phones (beginListen), in the console's turn: a double tap runs one after the other. */
export function startListen(
  strip: string,
  mode: ListenMode | null,
  by: Listener,
  permissions: readonly Permission[],
): Promise<ListenStatus> {
  return inConsoleTurn(async () =>
    listenStatusOf(await beginListen(strip, mode, by, permissions)),
  )
}
