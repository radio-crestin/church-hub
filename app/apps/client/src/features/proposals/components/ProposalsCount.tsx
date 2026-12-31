import { useTranslation } from 'react-i18next'

import { CountBadge } from '~/ui/badge'
import { useProposals } from '../hooks/useProposals'
import { waitingProposals } from '../utils/waitingProposals'

interface ProposalsCountProps {
  testId: string
  /** On an icon's corner: `small`. */
  size?: 'default' | 'small'
}

/** How many proposals wait, as the section's badge; nothing when none do. */
export function ProposalsCount({ testId, size }: ProposalsCountProps) {
  const { t } = useTranslation('proposals')
  const { data: proposals = [] } = useProposals()
  const count = waitingProposals(proposals).length
  return (
    <CountBadge
      count={count}
      label={t('waitingCount', { count })}
      testId={testId}
      size={size}
    />
  )
}
