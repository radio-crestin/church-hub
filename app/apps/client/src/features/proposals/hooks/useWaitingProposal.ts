import { useProposals } from './useProposals'
import type { ProposalTargetInput } from '../types'
import { isSameTarget } from '../utils/isSameTarget'

/**
 * Whether one's own proposal of this target still waits for the control
 * room, from the proposals list the app already keeps fresh (no polling of
 * its own). Answered, it can be proposed again.
 */
export function useWaitingProposal(
  target: ProposalTargetInput | undefined,
): boolean {
  const { data: proposals = [] } = useProposals()
  if (!target) return false
  // Newest first: the last word on this target is the first match.
  const latest = proposals.find((p) => isSameTarget(p.target, target))
  return latest?.state === 'waiting'
}
