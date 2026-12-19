import { CheckCircle2, Globe, ShieldCheck, Smartphone } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useCloudBackupStatus } from '~/features/backup'
import { OwnerSignInButtons, useCloudSyncSignIn } from '~/features/sync'

interface CloudStepProps {
  /** Signed in from this step: on to the church's name. */
  onSignedIn: () => void
  /** Goes on with cloud sync off: this computer alone. */
  onLocalOnly: () => void
}

const BENEFITS = [
  { key: 'page', icon: Globe },
  { key: 'backups', icon: ShieldCheck },
  { key: 'devices', icon: Smartphone },
] as const

/**
 * Third step: the sign-in to Church Hub Cloud, the one thing it asks for.
 * "Continue with Google" large, Apple under it, and a quiet way to use
 * this computer alone. Signing in turns cloud sync and backups on and goes
 * on to the church's name; Settings › Church Hub Cloud does it later too.
 */
export function CloudStep({ onSignedIn, onLocalOnly }: CloudStepProps) {
  const { t } = useTranslation(['onboarding', 'settings'])
  const { status, signIn, waitingFor, error } = useCloudSyncSignIn()
  const cloud = status?.cloud
  const backupsOn = useCloudBackupStatus().data?.signedIn ?? false
  const [started, setStarted] = useState(false)

  useEffect(() => {
    if (started && cloud) onSignedIn()
  }, [started, cloud, onSignedIn])

  return (
    <div className="space-y-6" data-testid="onboarding-cloud">
      <div className="space-y-2">
        <h1 className="text-xl font-semibold text-fg">{t('cloud.title')}</h1>
        <p className="text-sm text-fg-label">{t('cloud.description')}</p>
      </div>

      <ul className="space-y-3">
        {BENEFITS.map(({ key, icon: Icon }) => (
          <li
            key={key}
            className="flex items-center gap-3 text-sm text-fg-body"
          >
            <Icon
              aria-hidden="true"
              strokeWidth={1.5}
              className="h-4 w-4 shrink-0 text-fg-label"
            />
            {t(`cloud.benefits.${key}`)}
          </li>
        ))}
      </ul>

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
        <div className="space-y-4">
          <OwnerSignInButtons
            layout="hero"
            onSignIn={(provider) => {
              setStarted(true)
              signIn('connect', { provider })
            }}
            waiting={waitingFor !== null}
            testId="onboarding-cloud-sign-in"
          />
          {waitingFor && (
            <p className="text-center text-xs text-fg-hint" role="status">
              {t('settings:sections.cloudSync.signIn.waiting')}
            </p>
          )}
          {error && (
            <p role="alert" className="text-center text-sm font-medium text-fg">
              {t('cloud.failed')}
            </p>
          )}
          <div className="text-center">
            <button
              type="button"
              onClick={onLocalOnly}
              disabled={waitingFor !== null}
              className="inline-flex items-center rounded px-2 text-sm text-fg-label underline decoration-fg-hint underline-offset-4 touch:min-h-11 transition-colors hover:text-fg hover:decoration-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-50"
              data-testid="onboarding-cloud-local-only"
            >
              {t('cloud.localOnly')}
            </button>
          </div>
        </div>
      )}

      {!cloud && (
        <p className="text-center text-xs text-fg-hint">{t('cloud.later')}</p>
      )}
    </div>
  )
}
