import { useTranslation } from 'react-i18next'

import type { ObsNeeds } from '../types'

interface ObsNeedsNoticeProps {
  needs: ObsNeeds | null
  hasFailed: boolean
}

/** What the person does next so Church Hub can connect to OBS, said as it changes; nothing when nothing is missing. */
export function ObsNeedsNotice({ needs, hasFailed }: ObsNeedsNoticeProps) {
  const { t } = useTranslation('livestream')
  return (
    <p role="status" className="w-full text-sm text-fg-body empty:hidden">
      {needs ? (
        <span data-testid={`obs-needs-${needs}`}>
          {t(`obs.needs.${needs}`)}
        </span>
      ) : (
        hasFailed && (
          <span className="text-warning" data-testid="obs-connect-failed">
            {t('obs.connectFailed')}
          </span>
        )
      )}
    </p>
  )
}
