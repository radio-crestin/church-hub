import { useTranslation } from 'react-i18next'

import { SyncFacts } from './SyncFacts'
import type { BackendStatus } from '../service/backendStatus'

/** Changes made in a service right after an update: why they wait, and until when. */
export function SyncAfterService({ sync }: { sync: BackendStatus['sync'] }) {
  const { t } = useTranslation('sidebar')
  return (
    <section className="space-y-1" data-testid="sync-after-service">
      <h3 className="font-medium text-fg">{t('backendStatus.wait.title')}</h3>
      <p className="text-xs text-fg-hint">
        {t('backendStatus.wait.description')}
      </p>
      <SyncFacts sync={sync} />
    </section>
  )
}
