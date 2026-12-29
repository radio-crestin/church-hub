import { Undo2, Video } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'
import { Button } from '~/ui/button/Button'
import { SectionHeader } from '~/ui/page'
import { ObsConnectPrompt } from './ObsConnectPrompt'
import { SceneSyncDetail } from './SceneSyncDetail'
import { SceneSyncGrid } from './SceneSyncGrid'
import { SoundSyncLine } from './SoundSyncLine'
import { SyncRunPanel } from './SyncRunPanel'
import { useObsStatus } from '../hooks/useObsStatus'
import { useObsSyncAction } from '../hooks/useObsSyncAction'
import { formatMs } from '../utils/formatMs'

const ACTIVE = ['waiting', 'recording', 'analyzing']

/**
 * Settings › Livestream › Cameras: line every OBS camera's picture up with the
 * mixer's sound, on Livestream's OBS connection. Scenes and their cameras
 * in a grid, the picked scene's test, result and saved settings beside it.
 */
export function CamerasPlace() {
  const { t } = useTranslation('mixing')
  const { hasPermission } = usePermissions()
  const canControl = hasPermission('mixing.control')
  const status = useObsStatus()
  const start = useObsSyncAction('obs_sync_start')
  const cancel = useObsSyncAction('obs_sync_cancel')
  const undo = useObsSyncAction('obs_sync_undo')
  const [picked, setPicked] = useState<string | null>(null)

  const data = status.data
  const connected = data?.connection.connected === true
  const run = data?.lastTest ?? null
  const active = run && ACTIVE.includes(run.status) ? run : null
  const scenes = data?.scenes ?? []
  const scene = picked && scenes.includes(picked) ? picked : null
  const mixer =
    data?.audioInputs?.find((a) => a.mixerCandidate === 'default') ??
    data?.audioInputs?.find((a) => a.name === run?.audio.name)
  const measure = (name: string | null) => {
    setPicked(name)
    start.mutate(name ? { scene: name } : {})
  }
  const error = start.error ?? cancel.error ?? undo.error

  return (
    <section
      data-testid="mixing-place-cameras"
      className="rounded-xl border border-line bg-panel p-4 sm:p-5"
    >
      <SectionHeader
        icon={Video}
        title={t('cameras.title')}
        description={t('cameras.description')}
        actions={
          connected &&
          canControl && (
            <>
              {data?.lastApplied && (
                <Button
                  variant="ghost"
                  onClick={() => undo.mutate({})}
                  disabled={undo.isPending || Boolean(active)}
                  className="h-11 sm:h-9"
                  data-testid="obs-sync-undo"
                >
                  <Undo2 className="h-4 w-4" strokeWidth={1.5} />
                  {t('cameras.undo')}
                </Button>
              )}
              <Button
                variant="secondary"
                onClick={() => measure(null)}
                disabled={start.isPending || Boolean(active)}
                className="h-11 sm:h-9"
                data-testid="obs-sync-measure-all"
              >
                {t('cameras.measureAll')}
              </Button>
            </>
          )
        }
      />
      {status.isPending && (
        <p className="text-sm text-fg-hint">{t('cameras.loading')}</p>
      )}
      {data && !connected && <ObsConnectPrompt connection={data.connection} />}
      {data && connected && (
        <div className="@container flex flex-col gap-3">
          {mixer && (
            <p className="text-sm text-fg-label tabular-nums">
              {t('cameras.mixerAudio', {
                name: mixer.name,
                offset: formatMs(mixer.syncOffsetMs),
              })}
            </p>
          )}
          {data.soundSync && <SoundSyncLine sync={data.soundSync} />}
          {data.warnings?.map((warning) => (
            <p
              key={warning}
              className="rounded-lg bg-field px-3 py-2 text-sm text-fg-body"
            >
              {warning}
            </p>
          ))}
          <div className="grid gap-3 @3xl:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)]">
            <SceneSyncGrid
              scenes={scenes}
              programScene={data.programScene}
              cameras={data.cameras ?? []}
              profiles={data.profiles}
              lastTest={run}
              selected={scene}
              onSelect={(name) => setPicked(name === scene ? null : name)}
              onMeasure={measure}
              measureDisabled={
                !canControl || start.isPending || Boolean(active)
              }
            />
            <div className="flex min-w-0 flex-col gap-3 rounded-lg border border-line p-3">
              {active && (
                <SyncRunPanel
                  run={active}
                  canControl={canControl}
                  cancelling={cancel.isPending}
                  onCancel={() => cancel.mutate({})}
                />
              )}
              <SceneSyncDetail
                scene={scene}
                lastTest={active ? null : run}
                profile={
                  data.profiles
                    .filter((p) => p.scene === scene)
                    .sort((a, b) => b.savedAt.localeCompare(a.savedAt))[0]
                }
                canControl={canControl}
              />
            </div>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-fg-body">
          {error.message}
        </p>
      )}
    </section>
  )
}
