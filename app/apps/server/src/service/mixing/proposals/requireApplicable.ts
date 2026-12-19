import type { MixProposal } from './types'
import { MixingInputError } from '../console/mixingErrors'
import { isHostFxValue } from '../hostfx/changes/isHostFxValue'
import { activeMixer } from '../mixers/activeMixer'
import { resolveMixer } from '../mixers/resolveMixer'

/**
 * Refuses a proposal that can't be applied now: decided already, for a
 * console that isn't the connected one, or for the virtual mixer's Host FX
 * slots of another console (a slot belongs to the console it is routed on).
 */
export function requireApplicable(proposal: MixProposal): void {
  if (proposal.status !== 'pending') {
    throw new MixingInputError(
      `That proposal was ${proposal.status} already`,
      'proposalDecided',
    )
  }
  resolveMixer(proposal.target)
  if (proposal.target.kind !== 'virtual') return
  const consoleId = activeMixer()?.id
  const elsewhere = proposal.changes.some(
    (c) => !isHostFxValue(c) || c.target.console !== consoleId,
  )
  if (elsewhere) {
    throw new MixingInputError(
      "Those Host FX slots are another console's: connect it to apply the proposal.",
      'mixerNotConnected',
    )
  }
}
