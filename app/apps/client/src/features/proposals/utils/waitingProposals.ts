import type { Proposal } from '../types'

/** The proposals still waiting for an answer. */
export function waitingProposals(proposals: Proposal[]): Proposal[] {
  return proposals.filter((proposal) => proposal.state === 'waiting')
}
