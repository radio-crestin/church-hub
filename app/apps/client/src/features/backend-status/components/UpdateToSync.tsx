import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { isWebApp } from '~/config'
import { Button } from '~/ui/button'
import { SyncFacts } from './SyncFacts'
import type { BackendStatus } from '../service/backendStatus'

/**
 * This version is too old to sync: what that means, and the way to update
 * it. The web app has its new version once it is loaded again.
 */
export function UpdateToSync({ sync }: { sync: BackendStatus['sync'] }) {
  const { t } = useTranslation('sidebar')
  const navigate = useNavigate()
  const text = isWebApp ? 'web' : 'app'

  return (
    <section className="space-y-1" data-testid="update-to-sync">
      <h3 className="font-medium text-fg">{t('backendStatus.update.title')}</h3>
      <p className="text-xs text-fg-hint">
        {t(`backendStatus.update.description.${text}`)}
      </p>
      <SyncFacts sync={sync} />
      <Button
        size="sm"
        variant="secondary"
        className="mt-2 max-md:min-h-11"
        onClick={() => {
          if (isWebApp) window.location.reload()
          else void navigate({ to: '/settings/updates' })
        }}
        data-testid="update-to-sync-button"
      >
        {t(`backendStatus.update.action.${text}`)}
      </Button>
    </section>
  )
}
