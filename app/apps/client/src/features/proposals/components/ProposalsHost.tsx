import { ProposeDialog } from './ProposeDialog'
import { useProposalOutcomeToasts } from '../hooks/useProposalOutcomeToasts'

/** Once in the app: the propose dialog, and the answers' toasts. */
export function ProposalsHost() {
  useProposalOutcomeToasts()
  return <ProposeDialog />
}
