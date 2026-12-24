import { RotateCcw, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, HeaderIconButton } from '~/ui/button'
import { ConfirmModal } from '~/ui/modal'
import { DiffRow } from './DiffRow'
import { type MixComparison, useMixDiff } from '../../hooks/useMixDiff'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixScenes } from '../../hooks/useMixScenes'
import { useMixSelection } from '../../hooks/useMixSelection'
import { useSceneActions } from '../../hooks/useSceneActions'
import { pictureSpecs } from '../../shown/utils/pictureSpecs'
import type { MixScene } from '../../types'
import { mixTargetKey } from '../../utils/mixValueKey'
import { sceneName } from '../../utils/sceneName'
import { setupKinds } from '../../utils/setupKinds'
import { targetStrip } from '../../utils/targetStrip'
import { LoadFailed } from '../LoadFailed'

interface ComparePanelProps {
  comparison: MixComparison
  onClose: () => void
}

/** What differs between a snapshot and now (or another, A/B), picked in the browser, and Restore: one change you can undo. */
export function ComparePanel({ comparison, onClose }: ComparePanelProps) {
  const { t, i18n } = useTranslation('mixing')
  const { mix, canControl, isConnected } = useMixingConsole()
  const { selectedKey, select } = useMixSelection()
  const diff = useMixDiff(comparison)
  const { data: snapshots = [] } = useMixScenes({ kind: 'snapshot' })
  const { data: backups = [] } = useMixScenes({ kind: 'backup' })
  const scenes = useSceneActions()
  const [askingSetup, setAskingSetup] = useState(false)
  const sceneOf = (id: number): MixScene | undefined =>
    [...snapshots, ...backups].find((scene) => scene.id === id)
  const nameOf = (id: number | 'now') => {
    if (id === 'now') return t('timeline.now')
    const scene = sceneOf(id)
    return scene ? sceneName(scene, t, i18n.language) : '…'
  }

  const title = t('timeline.sceneTitle', {
    a: nameOf(comparison.id),
    b: nameOf(comparison.against),
  })
  const scene = sceneOf(comparison.id)
  const entries = diff.data ?? []
  const pictures = pictureSpecs(
    entries.map((entry) => ({
      id: `${mixTargetKey(entry.target)}:${entry.param}`,
      target: entry.target,
      param: entry.param,
      before: entry.before,
      after: entry.after,
    })),
  )
  const setupDiffers = setupKinds(
    entries.flatMap((entry) => (entry.setup ? [entry.setup] : [])),
    t,
    i18n.language,
  )
  const soundDiffers = entries.some((entry) => !entry.setup)

  return (
    <section
      data-testid="mixing-compare"
      aria-label={title}
      className="mt-2 flex min-h-0 flex-col gap-2 rounded-lg border border-line p-2"
    >
      <div className="flex items-center gap-1">
        <h3 className="min-w-0 flex-1 truncate pl-1 text-sm font-medium text-fg">
          {title}
        </h3>
        <HeaderIconButton
          label={t('timeline.closeCompare')}
          onClick={onClose}
          data-testid="mixing-compare-close"
        >
          <X className="h-4 w-4" strokeWidth={1.5} />
        </HeaderIconButton>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {scene && comparison.against === 'now' && canControl && isConnected && (
          <>
            <Button
              variant="secondary"
              size="sm"
              disabled={scenes.restore.isPending || !soundDiffers}
              onClick={() => scenes.restore.mutate({ scene })}
              data-testid="mixing-compare-restore"
              className="max-md:h-11"
            >
              <RotateCcw
                className="h-4 w-4"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              {t('scenes.restore')}
            </Button>
            {setupDiffers && (
              <Button
                variant="ghost"
                size="sm"
                disabled={scenes.restore.isPending}
                onClick={() => setAskingSetup(true)}
                data-testid="mixing-compare-restore-setup"
                className="max-md:h-11"
              >
                {t('scenes.restoreSetup')}
              </Button>
            )}
          </>
        )}
        <p
          className="ml-auto px-1 text-xs text-fg-hint"
          data-testid="mixing-compare-count"
        >
          {diff.isLoading
            ? t('timeline.comparing')
            : !diff.isError &&
              t('timeline.differences', { count: entries.length })}
        </p>
      </div>
      {diff.isError && (
        <LoadFailed
          message={t('timeline.compareFailed')}
          onRetry={() => diff.refetch()}
          testId="mixing-compare-failed"
        />
      )}
      {entries.length > 0 && (
        <ul
          className="min-h-0 max-w-2xl overflow-y-auto"
          aria-label={t('timeline.differencesLabel')}
        >
          {entries.map((entry) => {
            const strip = targetStrip(entry.target)
            const key = `${mixTargetKey(entry.target)}:${entry.param}`
            return (
              <DiffRow
                key={key}
                entry={entry}
                mix={mix}
                selected={strip !== null && mixTargetKey(strip) === selectedKey}
                onSelect={strip ? () => select(strip) : null}
                picture={pictures.get(key)}
              />
            )
          })}
        </ul>
      )}
      {scene && (
        <ConfirmModal
          isOpen={askingSetup}
          title={t('scenes.restoreSetupTitle')}
          message={t('scenes.restoreSetupMessage', {
            name: sceneName(scene, t, i18n.language),
            kinds: setupDiffers,
          })}
          confirmLabel={t('scenes.restoreSetupConfirm')}
          onConfirm={() => {
            setAskingSetup(false)
            scenes.restore.mutate({ scene, withSetup: true })
          }}
          onCancel={() => setAskingSetup(false)}
          testId="mixing-restore-setup-confirm"
        />
      )}
    </section>
  )
}
