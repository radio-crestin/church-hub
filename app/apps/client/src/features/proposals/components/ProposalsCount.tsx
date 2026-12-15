import { useTranslation } from 'react-i18next'

import { CountBadge } from '~/ui/badge'
import { useProposals } from '../hooks/useProposals'
import { waitingProposals } from '../utils/waitingProposals'

/** How many proposals wait, as the section's badge; nothing when none do. */
export function ProposalsCount({ testId }: { testId: string }) {
  const { t } = useTranslation('proposals')
  const { data: proposals = [] } = useProposals()
  const count = waitingProposals(proposals).length
  return (
    <CountBadge
      count={count}
      label={t('waitingCount', { count })}
      testId={testId}
    />
  )
}
