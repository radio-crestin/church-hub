import { Crosshair, History, RotateCcw, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, HeaderIconButton } from '~/ui/button'
import { ConfirmModal } from '~/ui/modal'
import { useToast } from '~/ui/toast'
import { DiffRow } from './DiffRow'
import { type MixComparison, useMixDiff } from '../../hooks/useMixDiff'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixingMutation } from '../../hooks/useMixingMutation'
import { useMixScenes } from '../../hooks/useMixScenes'
import { useMixSelection } from '../../hooks/useMixSelection'
import { useSceneActions } from '../../hooks/useSceneActions'
import { useUndoMixChange } from '../../hooks/useUndoMixChange'
import {
  deleteMixLocator,
  saveMixLocator,
  undeleteMixLocator,
} from '../../service/mixLocators'
import { restoreMoment } from '../../service/restoreMoment'
import { pictureSpecs } from '../../shown/utils/pictureSpecs'
import type { MixLocator, MixScene } from '../../types'
import { formatClock } from '../../utils/formatClock'
import { mixTargetKey } from '../../utils/mixValueKey'
import { restoreToast } from '../../utils/restoreToast'
import { sceneName } from '../../utils/sceneName'
import { setupKinds } from '../../utils/setupKinds'
import { targetStrip } from '../../utils/targetStrip'
import { LoadFailed } from '../LoadFailed'

interface ComparePanelProps {
  comparison: MixComparison
  locator: MixLocator | null
  /** Picking the end of the span on the track. */
  pickingEnd: boolean
  onPickEnd: (on: boolean) => void
  onClose: () => void
}

/**
 * What differs between two moments of the service (from a locator or a tap
 * on the track) or between a snapshot and now (or another, A/B), and the
 * one step back: "Back to 10:32" or Restore, each one change you can undo.
 */
export function ComparePanel({
  comparison,
  locator,
  pickingEnd,
  onPickEnd,
  onClose,
}: ComparePanelProps) {
  const { t, i18n } = useTranslation('mixing')
  const { mix, canControl, isConnected } = useMixingConsole()
  const { selectedKey, select } = useMixSelection()
  const diff = useMixDiff(comparison)
  const { data: snapshots = [] } = useMixScenes({ kind: 'snapshot' })
  const { data: backups = [] } = useMixScenes({ kind: 'backup' })
  const { showToast } = useToast()
  const undo = useUndoMixChange()
  const scenes = useSceneActions()
  const [draft, setDraft] = useState<string | null>(null)
  const [askingSetup, setAskingSetup] = useState(false)
  const clock = (at: number) => formatClock(at, i18n.language)
  const sceneOf = (id: number): MixScene | undefined =>
    [...snapshots, ...backups].find((scene) => scene.id === id)
  const nameOf = (id: number | 'now') => {
    if (id === 'now') return t('timeline.now')
    const scene = sceneOf(id)
    return scene ? sceneName(scene, t, i18n.language) : '…'
  }

  const back = useMixingMutation(
    async ({ at, withSetup }: { at: number; withSetup?: boolean }) => {
      const result = await restoreMoment(at, withSetup)
      if (!result) {
        showToast(t('timeline.nothingSince'), 'info')
        return
      }
      const time = clock(at)
      const toast = restoreToast(
        result,
        {
          failed: () => t('timeline.backFailed'),
          partly: () => t('timeline.backPartly', { time }),
          done: () => t('timeline.backDone', { time }),
          nothing: () => t('timeline.nothingSince'),
          onlySetup: (kinds) => t('timeline.onlySetupSince', { kinds }),
        },
        t,
        i18n.language,
      )
      const { groupId } = toast
      showToast(toast.message, toast.kind, {
        duration: toast.duration,
        action: groupId
          ? {
              label: t('changes.undo'),
              onClick: () => undo.mutate({ target: { groupId } }),
            }
          : undefined,
      })
    },
    'mixing-write',
  )
  const renameLocator = useMixingMutation((name: string) =>
    saveMixLocator({ id: locator?.id, name }),
  )
  const removeLocator = useMixingMutation(async (target: MixLocator) => {
    await deleteMixLocator(target.id)
    onClose()
    showToast(
      t('timeline.locatorRemoved', { name: target.name || clock(target.at) }),
      'info',
      {
        action: {
          label: t('changes.undo'),
          onClick: () =>
            void undeleteMixLocator(target.id).catch(() =>
              showToast(t('scenes.undoDeleteFailed'), 'error'),
            ),
        },
      },
    )
  })

  const isMoments = comparison.kind === 'moments'
  const title = isMoments
    ? comparison.to === null
      ? t('timeline.sinceTitle', {
          from: locator?.name || clock(comparison.from),
        })
      : t('timeline.betweenTitle', {
          from: clock(comparison.from),
          to: clock(comparison.to),
        })
    : t('timeline.sceneTitle', {
        a: nameOf(comparison.id),
        b: nameOf(comparison.against),
      })
  const scene = comparison.kind === 'scene' ? sceneOf(comparison.id) : undefined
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
  const backName = isMoments ? locator?.name || clock(comparison.from) : ''

  const commitName = () => {
    const name = draft?.trim()
    if (draft !== null && name !== (locator?.name ?? '')) {
      renameLocator.mutate(name ?? '')
    }
    setDraft(null)
  }

  return (
    <section
      data-testid="mixing-compare"
      aria-label={title}
      className="flex min-h-0 flex-col gap-2 rounded-lg border border-line p-2"
    >
      <div className="flex items-center gap-1">
        {draft === null ? (
          <h3 className="min-w-0 flex-1 truncate pl-1 text-sm font-medium text-fg">
            {title}
          </h3>
        ) : (
          <input
            autoFocus
            aria-label={t('timeline.locatorName')}
            value={draft}
            maxLength={120}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commitName}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commitName()
              if (event.key === 'Escape') setDraft(null)
            }}
            data-testid="mixing-locator-name"
            className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-field px-2 text-sm text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 max-md:text-base"
          />
        )}
        {locator && canControl && draft === null && (
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDraft(locator.name)}
              data-testid="mixing-locator-rename"
              className="max-md:h-11"
            >
              {t('timeline.renameLocator')}
            </Button>
            <HeaderIconButton
              label={t('timeline.removeLocator')}
              onClick={() => removeLocator.mutate(locator)}
              data-testid="mixing-locator-remove"
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.5} />
            </HeaderIconButton>
          </>
        )}
        <HeaderIconButton
          label={t('timeline.closeCompare')}
          onClick={onClose}
          data-testid="mixing-compare-close"
        >
          <X className="h-4 w-4" strokeWidth={1.5} />
        </HeaderIconButton>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {isMoments && canControl && isConnected && comparison.to === null && (
          <>
            <Button
              variant="secondary"
              size="sm"
              disabled={back.isPending || !soundDiffers}
              onClick={() => back.mutate({ at: comparison.from })}
              data-testid="mixing-compare-back"
              className="max-md:h-11"
            >
              <History
                className="h-4 w-4"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              {t('timeline.backTo', { time: backName })}
            </Button>
            {setupDiffers && (
              <Button
                variant="ghost"
                size="sm"
                disabled={back.isPending}
                onClick={() => setAskingSetup(true)}
                data-testid="mixing-compare-back-setup"
                className="max-md:h-11"
              >
                {t('timeline.backSetup')}
              </Button>
            )}
          </>
        )}
        {isMoments && (
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={pickingEnd}
            onClick={() => onPickEnd(!pickingEnd)}
            data-testid="mixing-compare-pick-end"
            className={`max-md:h-11 ${pickingEnd ? 'bg-selected text-fg' : ''}`}
          >
            <Crosshair
              className="h-4 w-4"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            {pickingEnd ? t('timeline.pickingEnd') : t('timeline.pickEnd')}
          </Button>
        )}
        {scene &&
          comparison.kind === 'scene' &&
          comparison.against === 'now' &&
          canControl &&
          isConnected && (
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
      {isMoments && (
        <ConfirmModal
          isOpen={askingSetup}
          title={t('timeline.backSetupTitle')}
          message={t('timeline.backSetupMessage', {
            time: backName,
            kinds: setupDiffers,
          })}
          confirmLabel={t('timeline.backSetupConfirm')}
          onConfirm={() => {
            setAskingSetup(false)
            back.mutate({ at: comparison.from, withSetup: true })
          }}
          onCancel={() => setAskingSetup(false)}
          testId="mixing-back-setup-confirm"
        />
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
