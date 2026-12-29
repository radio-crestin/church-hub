import type { ToolCaller } from './types'
import { MixingPermissionError } from '../console/mixingErrors'
import { text } from '../planText/planText'

/**
 * Refuses what runs code on this computer, or replaces its data, to a
 * sign-in others may have copied from the church network: like a terminal,
 * it takes a device that opened Church Hub with a new code.
 */
export function refuseCopiedSignIn(caller: ToolCaller, what: string): void {
  if (!caller.openSignIn) return
  throw new MixingPermissionError(
    `To ${what} from this device, open Church Hub on it with a new code: Settings › Phones on the church computer.`,
    text('refused.newCodeNeeded'),
  )
}
