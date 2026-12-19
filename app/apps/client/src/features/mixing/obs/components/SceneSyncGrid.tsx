import { Play } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { ObsCamera, SyncProfile, SyncRun } from '../types'
import { formatMs } from '../utils/formatMs'

interface SceneSyncGridProps {
  scenes: string[]
  programScene: string | undefined
  cameras: ObsCamera[]
  profiles: SyncProfile[]
  lastTest: SyncRun | null
  selected: string | null
  onSelect: (scene: string) => void
  onMeasure: (scene: string) => void
  /** A test runs, or this user may not start one. */
  measureDisabled: boolean
}

/**
 * Scenes down, cameras across, like a session grid: each cell is a camera
 * in that scene with its last measured delay (picture after sound); the
 * row ends with the scene's saved profile and its Measure button.
 */
export function SceneSyncGrid({
  scenes,
  programScene,
  cameras,
  profiles,
  lastTest,
  selected,
  onSelect,
  onMeasure,
  measureDisabled,
}: SceneSyncGridProps) {
  const { t } = useTranslation('mixing')
  const shown = cameras.filter((c) => c.usedInScenes.length > 0)
  const measured = (name: string) =>
    lastTest?.status === 'measured'
      ? lastTest.results?.find((r) => r.name === name && !r.problem)
      : undefined
  const profileOf = (scene: string) => profiles.find((p) => p.scene === scene)

  if (scenes.length === 0 || shown.length === 0) {
    return (
      <p className="rounded-lg bg-field px-3 py-3 text-sm text-fg-hint">
        {t('cameras.noScenes')}
      </p>
    )
  }
  return (
    <div className="min-w-0 overflow-x-auto rounded-lg border border-line scrollbar-thin">
      <table
        className="w-full border-collapse text-sm"
        data-testid="obs-sync-grid"
      >
        <thead>
          <tr className="bg-field text-left text-xs text-fg-label">
            <th
              scope="col"
              className="sticky left-0 z-10 bg-field px-3 py-2 font-medium"
            >
              {t('cameras.scene')}
            </th>
            {shown.map((camera) => (
              <th
                key={camera.name}
                scope="col"
                className="min-w-28 border-l border-line px-3 py-2 font-medium"
              >
                <span className="line-clamp-1">{camera.name}</span>
              </th>
            ))}
            <th scope="col" className="border-l border-line px-3 py-2">
              <span className="sr-only">{t('cameras.measure')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {scenes.map((scene) => {
            const isSelected = scene === selected
            const profile = profileOf(scene)
            return (
              <tr
                key={scene}
                data-testid={`obs-sync-scene-${scene}`}
                className={`border-t border-line ${isSelected ? 'bg-selected' : 'hover:bg-hover'}`}
              >
                <th
                  scope="row"
                  className={`sticky left-0 z-10 p-0 text-left font-normal ${isSelected ? 'bg-selected' : 'bg-panel'}`}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(scene)}
                    aria-pressed={isSelected}
                    className="flex min-h-11 w-full min-w-36 flex-col justify-center gap-0.5 px-3 py-1.5 text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus"
                  >
                    <span className="flex items-center gap-2">
                      <span className="line-clamp-1 text-fg">{scene}</span>
                      {scene === programScene && (
                        <span className="shrink-0 rounded bg-live-fill px-1.5 text-xs font-medium text-white">
                          {t('cameras.onAir')}
                        </span>
                      )}
                    </span>
                    {profile && (
                      <span className="line-clamp-1 text-xs text-fg-hint">
                        {t('cameras.profileNamed', { name: profile.name })}
                      </span>
                    )}
                  </button>
                </th>
                {shown.map((camera) => {
                  const inScene = camera.usedInScenes.includes(scene)
                  const result = inScene ? measured(camera.name) : undefined
                  return (
                    <td
                      key={camera.name}
                      className="border-l border-line px-3 py-1.5 align-middle"
                    >
                      {inScene ? (
                        <span className="flex flex-col tabular-nums">
                          <span
                            className={result ? 'text-fg-body' : 'text-fg-hint'}
                          >
                            {result
                              ? formatMs(result.delayMs)
                              : t('cameras.notMeasured')}
                          </span>
                          {camera.renderDelayMs > 0 && (
                            <span className="text-xs text-fg-hint">
                              {t('cameras.renderDelay', {
                                ms: camera.renderDelayMs,
                              })}
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="sr-only">
                          {t('cameras.notInScene')}
                        </span>
                      )}
                    </td>
                  )
                })}
                <td className="border-l border-line px-2 py-1.5 text-right">
                  <button
                    type="button"
                    onClick={() => onMeasure(scene)}
                    disabled={measureDisabled}
                    aria-label={t('cameras.measureScene', { scene })}
                    title={t('cameras.measureScene', { scene })}
                    data-testid={`obs-sync-measure-${scene}`}
                    className="inline-grid h-11 w-11 place-items-center rounded-lg text-fg-label hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:opacity-50 sm:h-8 sm:w-8"
                  >
                    <Play className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
