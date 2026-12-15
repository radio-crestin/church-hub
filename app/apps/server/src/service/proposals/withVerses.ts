import { passageVerses } from './passageVerses'
import type { Proposal, ProposalRecord } from './types'

/** A proposal with its passage's verses, for the operator to present. */
export function withVerses(proposal: ProposalRecord): Proposal {
  const verses =
    proposal.target.kind === 'bible' ? passageVerses(proposal.target) : []
  return { ...proposal, verses }
}
