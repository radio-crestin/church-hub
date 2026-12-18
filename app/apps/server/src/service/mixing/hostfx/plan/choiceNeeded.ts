import type { PlanBuilder } from './PlanBuilder'
import type { XairRouted } from './xairRouted'
import type { UsbSendCandidate } from '../../routing/usbSendCandidate'
import { usbSendCandidatesText } from '../../routing/usbSendCandidatesText'

/** The plan when no USB send is free: nothing routed, the candidates for the person. */
export function choiceNeeded(
  plan: PlanBuilder,
  candidates: UsbSendCandidate[],
  returns: number[],
): XairRouted {
  plan.warnings.push(
    `No free USB send: every one carries a named or linked channel, a mix or another slot's audio. Ask which to take (${usbSendCandidatesText(candidates)}), then plan again with usbSend.`,
  )
  return {
    engine: { inputs: [], outputs: [], passthrough: [] },
    returns,
    occupied: [],
    needsChoice: candidates,
  }
}
