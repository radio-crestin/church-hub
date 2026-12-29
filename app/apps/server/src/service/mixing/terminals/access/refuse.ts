import { reachesTerminals } from './reachesTerminals'
import type { TerminalCaller } from './TerminalCaller'
import { readTerminalSettings } from './terminalSettings'
import { MixingPermissionError } from '../../console/mixingErrors'

/** Whether a new code would let this device in: its own may have been copied. */
export const needsNewCode = (caller: TerminalCaller): boolean =>
  !caller.local &&
  caller.openSignIn === true &&
  readTerminalSettings().otherDevices

/** Why a caller can't, as a 403: a sign-in others may hold, other devices are off, or it isn't theirs to do. */
export function refuse(caller: TerminalCaller, what: string): never {
  if (needsNewCode(caller)) {
    throw new MixingPermissionError(
      `${what} needs a new code on this device: Settings › Phones on the church computer`,
    )
  }
  throw new MixingPermissionError(
    reachesTerminals(caller)
      ? `${what} runs a shell on this computer: only an administrator can`
      : `${what}: terminals from other devices are off. An administrator can turn them on at this computer, in Settings › Mixing › AI agents`,
  )
}
