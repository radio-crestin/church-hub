import { AlertTriangle } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { useSongUpdates } from '../hooks/useSongUpdates'
import { useSyncNow } from '../hooks/useSyncNow'

/**
 * On the song sync's own pages, once it stopped before its end (it hung or
 * crashed each time it ran): that nothing else is affected, and a way to try
 * again what it was doing.
 */
export function SongSyncStopped() {
  const { t } = useTranslation(['songDiscovery', 'common'])
  const { state, checkNow, pendingCount } = useSongUpdates()
  const { syncNow } = useSyncNow()
  if (!state?.stopped) return null

  const tryAgain = () =>
    state.stopped === 'sync-waiting' ? syncNow(pendingCount) : checkNow()

  return (
    <div
      role="status"
      data-testid="song-sync-stopped"
      className="flex items-start gap-3 rounded-lg border border-warning/40 bg-warning-tint p-3"
    >
      <AlertTriangle
        aria-hidden="true"
        className="mt-0.5 h-4 w-4 shrink-0 text-warning"
      />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-3 sm:flex-row">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-fg">{t('stopped.title')}</p>
          <p className="mt-0.5 text-sm text-fg-body">{t('stopped.text')}</p>
        </div>
        <Button
          variant="secondary"
          onClick={() => void tryAgain()}
          data-testid="song-sync-try-again"
        >
          {t('common:buttons.retry')}
        </Button>
      </div>
    </div>
  )
}
