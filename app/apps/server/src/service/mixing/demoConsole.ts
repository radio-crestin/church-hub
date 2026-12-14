import type { ConsoleAddress } from './types'

/** The demo mixer: an X32 simulated in this process, never on the network; its scene is named `demo`. */
export const DEMO_CONSOLE: ConsoleAddress = {
  kind: 'practice',
  host: 'demo',
  port: 0,
}
