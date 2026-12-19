import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { SyncResult } from './SyncResult'
import { useObsSyncAction } from '../hooks/useObsSyncAction'
import type { SyncProfile, SyncRun } from '../types'

interface SceneSyncDetailProps {
  /** The scene picked in the grid; null for every camera. */
  scene: string | null
  lastTest: SyncRun | null
  profile: SyncProfile | undefined
  canControl: boolean
}

const Block = ({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) => (
  <section className="flex flex-col gap-2 border-t border-line pt-3 first:border-t-0 first:pt-0">
    <h4 className="text-xs font-medium text-fg-label">{title}</h4>
    {children}
  </section>
)

/** The picked scene, like a scene's own panel: its last test and result, and its saved settings. */
export function SceneSyncDetail({
  scene,
  lastTest,
  profile,
  canControl,
}: SceneSyncDetailProps) {
  const { t, i18n } = useTranslation('mixing')
  const apply = useObsSyncAction('obs_sync_apply')
  const save = useObsSyncAction('obs_sync_profile_save')
  const applyProfile = useObsSyncAction('obs_sync_profile_apply')
  const remove = useObsSyncAction('obs_sync_profile_delete')
  const profileName = scene ?? t('cameras.allCameras')
  const test = lastTest && lastTest.scene === scene ? lastTest : null
  const error = [apply, save, applyProfile, remove].find((a) => a.error)?.error
  const date = (iso: string) =>
    new Date(iso).toLocaleString(i18n.language, {
      dateStyle: 'medium',
      timeStyle: 'short',
    })

  return (
    <div data-testid="obs-sync-detail" className="flex flex-col gap-3">
      <h3 className="text-base font-semibold text-fg">{profileName}</h3>
      <Block title={t('cameras.result.lastTest')}>
        {!test && (
          <p className="text-sm text-fg-hint">{t('cameras.result.none')}</p>
        )}
        {test?.status === 'measured' && (
          <SyncResult
            run={test}
            canControl={canControl}
            applying={apply.isPending}
            onApply={(saveAs) => apply.mutate(saveAs ? { saveAs } : {})}
            profileName={profileName}
          />
        )}
        {(test?.status === 'failed' || test?.status === 'cancelled') && (
          <div className="flex flex-col gap-1">
            <p className="text-sm font-medium text-fg">
              {t(`cameras.run.${test.status}`)}
            </p>
            {test.error && (
              <p className="text-sm text-fg-label">{test.error}</p>
            )}
          </div>
        )}
        {test?.restoreProblems && test.restoreProblems.length > 0 && (
          <p className="text-xs text-fg-hint">
            {t('cameras.run.restoreProblems', {
              list: test.restoreProblems.join('; '),
            })}
          </p>
        )}
      </Block>
      <Block title={t('cameras.profile.title')}>
        {profile ? (
          <div data-testid="obs-sync-profile" className="flex flex-col gap-2">
            <p className="text-sm text-fg-body">
              {t('cameras.profile.summary', {
                offset: profile.audio.offsetMs,
                count: profile.cameras.length,
              })}
            </p>
            <p className="text-xs text-fg-hint">
              {t('cameras.profile.savedAt', { date: date(profile.savedAt) })}
            </p>
            {canControl && (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  onClick={() => applyProfile.mutate({ name: profile.name })}
                  disabled={applyProfile.isPending}
                  className="h-11 sm:h-9"
                >
                  {t('cameras.profile.apply')}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => remove.mutate({ name: profile.name })}
                  disabled={remove.isPending}
                  className="h-11 sm:h-9"
                >
                  {t('cameras.profile.delete')}
                </Button>
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-fg-hint">{t('cameras.profile.none')}</p>
        )}
        {canControl && (
          <Button
            variant="outline"
            onClick={() =>
              save.mutate({ name: profileName, ...(scene ? { scene } : {}) })
            }
            disabled={save.isPending}
            className="h-11 self-start sm:h-9"
            data-testid="obs-sync-save-profile"
          >
            {t('cameras.profile.saveCurrent')}
          </Button>
        )}
      </Block>
      {error && (
        <p role="alert" className="text-sm text-fg-body">
          {error.message}
        </p>
      )}
    </div>
  )
}
