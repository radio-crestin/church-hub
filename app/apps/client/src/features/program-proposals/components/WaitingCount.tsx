import { useTranslation } from 'react-i18next'

import { CountBadge } from '~/ui/badge'

/** How many proposed changes wait for an answer, read out in words. */
export function WaitingCount({ count }: { count: number }) {
  const { t } = useTranslation('schedules')
  return (
    <CountBadge
      count={count}
      label={t('proposals.waitingCount', { count })}
      testId="program-proposals-count"
    />
  )
}
