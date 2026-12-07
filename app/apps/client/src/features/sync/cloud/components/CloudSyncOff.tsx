import { Cloud, Loader2, LogIn } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { CloudRecoverCard } from './CloudRecoverCard'
import type { OwnerSignInIntent } from '../service'

interface CloudSyncOffProps {
  signIn: (intent: OwnerSignInIntent) => void
  waitingFor: OwnerSignInIntent | null
  /** The owner signed in to recover: their churches are listed. */
  ownerEmail: string | null
}

/**
 * Signed in to Church Hub Cloud (cloud backups on), but cloud sync is off
 * on this PC: turn it on with the same Google account, or recover a church
 * already set up on another PC.
 */
export function CloudSyncOff({
  signIn,
  waitingFor,
  ownerEmail,
}: CloudSyncOffProps) {
  const { t } = useTranslation('settings')

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-line p-4">
        <div className="flex items-start gap-3">
          <Cloud
            strokeWidth={1.5}
            className="mt-0.5 h-5 w-5 flex-shrink-0 text-fg-label"
          />
          <div className="min-w-0 flex-1">
            <h4 className="text-sm font-medium text-fg">
              {t('sections.cloudSync.off.title')}
            </h4>
            <p className="mt-0.5 text-xs text-fg-hint">
              {t('sections.cloudSync.off.description')}
            </p>
            <Button
              size="sm"
              className="mt-3 max-md:min-h-11"
              disabled={waitingFor !== null}
              onClick={() => signIn('connect')}
              data-testid="cloud-sync-turn-on"
            >
              {waitingFor === 'connect' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogIn strokeWidth={1.5} className="h-4 w-4" />
              )}
              {t('sections.cloudSync.off.signIn')}
            </Button>
          </div>
        </div>
      </div>
      <CloudRecoverCard
        signIn={signIn}
        waitingFor={waitingFor}
        ownerEmail={ownerEmail}
      />
    </div>
  )
}
