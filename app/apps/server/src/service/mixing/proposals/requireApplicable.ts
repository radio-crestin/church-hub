import type { MixProposal } from './types'
import { MixingInputError } from '../console/mixingErrors'
import { resolveMixer } from '../mixers/resolveMixer'

/**
 * Refuses a proposal that can't be applied now: decided already, for the
 * virtual mixer (its writes aren't in the change log yet, so they couldn't
 * be undone), or for a console that isn't the connected one.
 */
export function requireApplicable(proposal: MixProposal): void {
  if (proposal.status !== 'pending') {
    throw new MixingInputError(
      `That proposal was ${proposal.status} already`,
      'proposalDecided',
    )
  }
  if (proposal.target.kind === 'virtual') {
    throw new MixingInputError(
      "The virtual mixer can't apply a proposal yet: its changes aren't in the change log, so they couldn't be undone. Make the change by hand, or dismiss it.",
      'proposalVirtual',
    )
  }
  resolveMixer(proposal.target)
}
