import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'

/** The videos are on the hub: a church not on Church Hub Cloud is shown the way. */
export function CloudOffNote() {
  const { t } = useTranslation('videos')
  const { hasPermission } = usePermissions()
  return (
    <p data-testid="videos-cloud-off" className="text-sm text-fg-label">
      {t('watch.cloud')}{' '}
      {hasPermission('settings.view') && (
        <Link
          to="/settings/cloud"
          className="font-medium text-focus hover:underline"
        >
          {t('watch.cloudLink')}
        </Link>
      )}
    </p>
  )
}
