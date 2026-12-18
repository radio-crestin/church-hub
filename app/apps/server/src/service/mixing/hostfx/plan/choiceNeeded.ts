import type { PlanBuilder } from './PlanBuilder'
import type { XairRouted } from './xairRouted'
import { text } from '../../planText/planText'
import type { UsbSendCandidate } from '../../routing/usbSendCandidate'

/** The plan when no USB send is free: nothing routed, the candidates for the person. */
export function choiceNeeded(
  plan: PlanBuilder,
  candidates: UsbSendCandidate[],
  returns: number[],
): XairRouted {
  plan.warnings.push(text('warning.noFreeUsbSend'))
  return {
    engine: { inputs: [], outputs: [], passthrough: [] },
    returns,
    occupied: [],
    needsChoice: candidates,
  }
}
