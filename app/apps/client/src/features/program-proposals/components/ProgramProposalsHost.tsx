import { useProgramProposalOutcomeToasts } from '../hooks/useProgramProposalOutcomeToasts'

/** Once in the app: the proposer's toasts when a program proposal is answered. */
export function ProgramProposalsHost() {
  useProgramProposalOutcomeToasts()
  return null
}
