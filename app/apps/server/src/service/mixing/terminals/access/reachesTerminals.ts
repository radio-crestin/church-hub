import type { TerminalCaller } from './TerminalCaller'
import { readTerminalSettings } from './terminalSettings'

/**
 * A terminal is a shell on this computer. From another device it opens only
 * with a sign-in nobody else could have copied (the secure link's, the phone
 * app's), and for nobody once an administrator turned off "Terminals from
 * other devices" here.
 */
export function reachesTerminals(caller: TerminalCaller): boolean {
  return (
    caller.local || (!caller.openSignIn && readTerminalSettings().otherDevices)
  )
}
