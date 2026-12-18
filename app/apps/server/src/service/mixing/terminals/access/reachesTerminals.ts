import type { TerminalCaller } from './TerminalCaller'
import { readTerminalSettings } from './terminalSettings'

/**
 * A terminal is a shell on this computer, and the LAN is plain HTTP (a
 * sniffed cookie): from another device, nobody watches, starts or types
 * unless an administrator turned on "Terminals from other devices" here.
 */
export function reachesTerminals(caller: TerminalCaller): boolean {
  return caller.local || readTerminalSettings().otherDevices
}
