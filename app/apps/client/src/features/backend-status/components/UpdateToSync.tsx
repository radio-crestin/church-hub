import { useTranslation } from 'react-i18next'

import { isWebApp } from '~/config'
import { SyncFacts } from './SyncFacts'
import { UpdateToSyncButton } from './UpdateToSyncButton'
import type { BackendStatus } from '../service/backendStatus'

/** This version is too old to sync: what that means, and the way to update it. */
export function UpdateToSync({
  sync,
  onLeave,
}: {
  sync: BackendStatus['sync']
  onLeave: () => void
}) {
  const { t } = useTranslation('sidebar')
  return (
    <section className="space-y-1" data-testid="update-to-sync">
      <h3 className="font-medium text-fg">{t('backendStatus.update.title')}</h3>
      <p className="text-xs text-fg-hint">
        {t(`backendStatus.update.description.${isWebApp ? 'web' : 'app'}`)}
      </p>
      <SyncFacts sync={sync} />
      <UpdateToSyncButton className="mt-2" onPress={onLeave} />
    </section>
  )
}
