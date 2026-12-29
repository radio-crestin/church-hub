import { agentAsksFirst } from './agentAsksFirst'
import { beginListen } from './beginListen'
import { listenStatusOf } from './listenStatusOf'
import type { Listener, ListenMode, ListenStatus } from './types'
import type { Permission } from '../../users'
import { inConsoleTurn } from '../changes/consoleTurn'

/** Listens to one strip on the phones (beginListen), in the console's turn: a double tap runs one after the other. An agent asks first (agentAsksFirst). */
export function startListen(
  strip: string,
  mode: ListenMode | null,
  by: Listener,
  permissions: readonly Permission[],
  personAgreed = false,
): Promise<ListenStatus> {
  return inConsoleTurn(async () => {
    await agentAsksFirst(by, personAgreed)
    return listenStatusOf(await beginListen(strip, mode, by, permissions))
  })
}
