import { consoleDriver } from './consoleDriver'
import type { MixerDriver } from './types'

/** The mixers that answer now. */
export const readyMixers = (): MixerDriver[] =>
  [consoleDriver()].filter((driver) => driver !== null)
