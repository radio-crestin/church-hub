import { CheckCircle2, Loader2, LogIn } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useCloudBackupStatus } from '~/features/backup'
import {
  ChurchProfileFields,
  type ChurchProfileInput,
  DEFAULT_COUNTRY,
} from '~/features/church-profile'
import { useCloudSyncSignIn } from '~/features/sync'
import { Button } from '~/ui/button'

interface CloudStepProps {
  /** Goes on with cloud sync off: this computer alone. */
  onLocalOnly: () => void
}

/**
 * Third step: the church's name, city and country, then the sign-in to
 * Church Hub Cloud with Google, which turns cloud sync on (the songs and
 * programs on every computer and phone, and online), names the church and
 * gives it its page on the web (`<web app>/<slug>`, shown once signed in),
 * and turns cloud backups on too; or go on with this computer alone.
 * Settings › Church Hub Cloud does it later too.
 */
export function CloudStep({ onLocalOnly }: CloudStepProps) {
  const { t } = useTranslation(['onboarding', 'settings'])
  const { status, signIn, waitingFor, error } = useCloudSyncSignIn()
  const cloud = status?.cloud
  const backupsOn = useCloudBackupStatus().data?.signedIn ?? false
  const [profile, setProfile] = useState<ChurchProfileInput>({
    name: '',
    city: '',
    country: DEFAULT_COUNTRY,
  })
  const named = Boolean(profile.name.trim() && profile.city.trim())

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
            {cloud.profile && (
              <p
                className="break-all text-xs text-fg-label"
                data-testid="onboarding-cloud-page"
              >
                {t('cloud.page', { url: cloud.profile.pageUrl })}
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
          <ChurchProfileFields
            idPrefix="onboarding-church"
            labels={{
              name: t('settings:sections.churchProfile.name'),
              namePlaceholder: t(
                'settings:sections.churchProfile.namePlaceholder',
              ),
              city: t('settings:sections.churchProfile.city'),
              country: t('settings:sections.churchProfile.country'),
            }}
            value={profile}
            onChange={setProfile}
            disabled={waitingFor !== null}
          />
          <div className="flex flex-col gap-2 pt-2 sm:flex-row">
            <Button
              onClick={() => signIn('connect', profile)}
              disabled={waitingFor !== null || !named}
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
