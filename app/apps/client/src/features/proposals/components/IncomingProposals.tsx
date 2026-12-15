import { useTranslation } from 'react-i18next'

import { IncomingProposalRow } from './IncomingProposalRow'
import { ProposalsEmpty } from './ProposalsEmpty'
import type { Proposal } from '../types'

/** The operator's list: the proposals still waiting, newest first. */
export function IncomingProposals({ proposals }: { proposals: Proposal[] }) {
  const { t } = useTranslation('proposals')
  if (proposals.length === 0) {
    return <ProposalsEmpty hint={t('panel.emptyHint')} />
  }
  return (
    <ul className="divide-y divide-line">
      {proposals.map((proposal) => (
        <IncomingProposalRow key={proposal.id} proposal={proposal} />
      ))}
    </ul>
  )
}
