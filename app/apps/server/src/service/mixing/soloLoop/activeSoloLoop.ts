import type { SoloLoop } from './types'
import { getActiveConsole } from '../tools/getActiveConsole'

/** The chosen console's solo loop, if it has one. */
export function activeSoloLoop(): SoloLoop | undefined {
  return getActiveConsole().console?.soloLoop
}
