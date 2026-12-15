import { useTranslation } from 'react-i18next'

import { MyProposalRow } from './MyProposalRow'
import { ProposalsEmpty } from './ProposalsEmpty'
import type { Proposal } from '../types'

/** The proposer's own proposals of the day, newest first, with their answers. */
export function MyProposals({ proposals }: { proposals: Proposal[] }) {
  const { t } = useTranslation('proposals')
  if (proposals.length === 0) {
    return <ProposalsEmpty hint={t('panel.mineEmptyHint')} />
  }
  return (
    <ul className="divide-y divide-line">
      {proposals.map((proposal) => (
        <MyProposalRow key={proposal.id} proposal={proposal} />
      ))}
    </ul>
  )
}
