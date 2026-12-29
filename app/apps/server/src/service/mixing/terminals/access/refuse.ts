import { reachesTerminals } from './reachesTerminals'
import type { TerminalCaller } from './TerminalCaller'
import { MixingPermissionError } from '../../console/mixingErrors'

/** Why a caller can't, as a 403: other devices are off, or it isn't theirs to do. */
export function refuse(caller: TerminalCaller, what: string): never {
  throw new MixingPermissionError(
    reachesTerminals(caller)
      ? `${what} runs a shell on this computer: only an administrator can`
      : `${what}: terminals from other devices are off. An administrator can turn them on at this computer, in Settings › Mixing › AI agents`,
  )
}
