import { getActiveConsole } from '../../../tools/getActiveConsole'
import type { VirtualMixerSaved } from '../types'

/**
 * Whether a virtual mixer's console inputs follow the chosen console's
 * mutes: it reads from that console, or from whichever is chosen (no console
 * set, the default).
 */
export function followsChosenConsole({
  sourceConsoleId,
}: VirtualMixerSaved): boolean {
  return (
    sourceConsoleId === null ||
    sourceConsoleId === getActiveConsole().console?.id
  )
}
