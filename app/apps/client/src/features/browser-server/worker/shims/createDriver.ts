import { MockDriver, memorySceneStores, X32Driver } from '@church-hub/mixer-osc'

import type { ConsoleKind } from '../../../../../../server/src/service/mixing/types'

/** The demo mixer's scenes, kept for this page's life. */
const scenes = memorySceneStores()

/** A console on the network: a browser can't reach one, so it never connects. */
class NetworkConsoleDriver extends X32Driver {
  override async connect(): Promise<void> {
    throw new Error('A mixer on the network needs the church computer')
  }
}

/**
 * `service/mixing/console/createDriver.ts` in the browser build: only the
 * demo mixer runs here (the landing's demo), its scene in memory.
 */
export function createDriver(kind: ConsoleKind): X32Driver {
  return kind === 'practice'
    ? new MockDriver(scenes)
    : new NetworkConsoleDriver()
}
