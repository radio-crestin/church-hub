import { useTranslation } from 'react-i18next'

import { MyProposalRow } from './MyProposalRow'
import type { Proposal } from '../types'

/** The proposer's own proposals of the day, newest first, with their answers. */
export function MyProposals({ proposals }: { proposals: Proposal[] }) {
  const { t } = useTranslation('proposals')
  if (proposals.length === 0) {
    return (
      <p className="px-3 py-6 text-sm text-fg-hint">{t('panel.mineEmpty')}</p>
    )
  }
  return (
    <ul className="divide-y divide-line">
      {proposals.map((proposal) => (
        <MyProposalRow key={proposal.id} proposal={proposal} />
      ))}
    </ul>
  )
}
