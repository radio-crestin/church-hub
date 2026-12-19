import { getActiveConsole } from '../../tools/getActiveConsole'

/** A console is connected: the broadcast mix knows which card to tap and which channels it has open. */
export function isConsoleConnected(): boolean {
  return getActiveConsole().status.state === 'connected'
}
