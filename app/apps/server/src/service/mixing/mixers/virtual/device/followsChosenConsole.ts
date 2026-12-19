import { readVirtualDevice } from './readVirtualDevice'
import { getActiveConsole } from '../../../tools/getActiveConsole'

/**
 * Whether the broadcast mix follows the chosen console's mutes: it reads
 * from that console, or from whichever is chosen (no console set, the
 * default).
 */
export function followsChosenConsole(): boolean {
  const source = readVirtualDevice()?.sourceConsoleId ?? null
  return source === null || source === getActiveConsole().console?.id
}
