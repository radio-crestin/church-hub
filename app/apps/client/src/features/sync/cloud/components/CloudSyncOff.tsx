import { Cloud } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { CloudRecoverCard } from './CloudRecoverCard'
import { OwnerSignInButtons } from './OwnerSignInButtons'
import type { OwnerSignIn, OwnerSignInIntent } from '../service'

interface CloudSyncOffProps {
  signIn: OwnerSignIn
  waitingFor: OwnerSignInIntent | null
  /** The owner signed in to recover: their churches are listed. */
  ownerEmail: string | null
}

/**
 * Signed in to Church Hub Cloud (cloud backups on), but cloud sync is off
 * on this PC: turn it on with the same account, or recover a church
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
            <div className="mt-3">
              <OwnerSignInButtons
                onSignIn={(provider) => signIn('connect', { provider })}
                waiting={waitingFor === 'connect'}
                disabled={waitingFor !== null}
                testId="cloud-sync-turn-on"
              />
            </div>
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
