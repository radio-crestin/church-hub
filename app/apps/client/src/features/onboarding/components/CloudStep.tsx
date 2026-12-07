import { CheckCircle2, Loader2, LogIn } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useCloudBackupStatus } from '~/features/backup'
import { useCloudSyncSignIn } from '~/features/sync'
import { Button } from '~/ui/button'

interface CloudStepProps {
  /** Goes on with cloud sync off: this computer alone. */
  onLocalOnly: () => void
}

/**
 * Third step: sign in to Church Hub Cloud with Google, which turns cloud
 * sync on (the songs and programs on every computer and phone, and online)
 * and cloud backups too, or go on with this computer alone. Settings ›
 * Backup › Church Hub Cloud does it later too.
 */
export function CloudStep({ onLocalOnly }: CloudStepProps) {
  const { t } = useTranslation(['onboarding', 'settings'])
  const { status, signIn, waitingFor, error } = useCloudSyncSignIn()
  const cloud = status?.cloud
  const backupsOn = useCloudBackupStatus().data?.signedIn ?? false

  return (
    <div className="space-y-5" data-testid="onboarding-cloud">
      <div className="space-y-2">
        <h1 className="text-xl font-semibold text-fg">{t('cloud.title')}</h1>
        <p className="text-sm text-fg-label">{t('cloud.description')}</p>
      </div>

      {cloud ? (
        <div
          className="flex items-start gap-3 rounded-lg bg-field p-3"
          data-testid="onboarding-cloud-connected"
        >
          <CheckCircle2
            strokeWidth={1.5}
            className="mt-0.5 h-5 w-5 shrink-0 text-ok"
          />
          <div className="min-w-0">
            <p className="text-sm font-medium text-fg">
              {t('settings:sections.cloudSync.on.title')}
            </p>
            {cloud.ownerEmail && (
              <p className="break-words text-xs text-fg-label">
                {t('settings:sections.cloudSync.on.owner', {
                  email: cloud.ownerEmail,
                })}
              </p>
            )}
            {backupsOn && (
              <p
                className="text-xs text-fg-label"
                data-testid="onboarding-cloud-backups-on"
              >
                {t('cloud.backupsOn')}
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              onClick={() => signIn('connect')}
              disabled={waitingFor !== null}
              data-testid="onboarding-cloud-sign-in"
            >
              {waitingFor ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogIn strokeWidth={1.5} className="h-4 w-4" />
              )}
              {t('cloud.signIn')}
            </Button>
            <Button variant="outline" onClick={onLocalOnly}>
              {t('cloud.localOnly')}
            </Button>
          </div>
          {waitingFor && (
            <p className="text-xs text-fg-hint">
              {t('settings:sections.cloudSync.signIn.waiting')}
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-live">
              {t('cloud.failed')}
            </p>
          )}
          <p className="pt-3 text-sm text-fg-hint">{t('cloud.later')}</p>
        </div>
      )}
    </div>
  )
}
