import { Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { CloudSyncOff } from './CloudSyncOff'
import { CloudSyncOn } from './CloudSyncOn'
import { useCloudSyncSignIn } from '../hooks'

/**
 * Cloud sync settings (T-172): turn it on with Google or as a guest, claim
 * a guest church, recover one on this PC, and the owner's tools.
 */
export function CloudSyncSection() {
  const { t } = useTranslation('settings')
  const { status, isLoading, signIn, waitingFor, error } = useCloudSyncSignIn()

  if (isLoading || !status) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-line p-4 text-sm text-fg-hint">
        <Loader2 className="h-4 w-4 animate-spin" />
        {t('sections.sync.loading')}
      </div>
    )
  }

  return (
    <div className="space-y-2" data-testid="cloud-sync-section">
      {status.cloud ? (
        <CloudSyncOn
          cloud={status.cloud}
          ownerSession={status.ownerSession}
          signIn={signIn}
          waitingFor={waitingFor}
        />
      ) : (
        <CloudSyncOff
          signIn={signIn}
          waitingFor={waitingFor}
          ownerEmail={status.ownerSession?.email ?? null}
        />
      )}
      {waitingFor && (
        <p className="text-xs text-fg-hint">
          {t('sections.cloudSync.signIn.waiting')}
        </p>
      )}
      {error && (
        <p className="text-xs text-live">
          {t('sections.cloudSync.signIn.failed')}
        </p>
      )}
    </div>
  )
}
