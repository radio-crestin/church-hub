import { Camera, ChevronDown, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ConfirmModal } from '~/ui/modal'
import { EmptyState } from '~/ui/page'
import { SaveSnapshotDialog } from './SaveSnapshotDialog'
import { ScopeDialog } from './ScopeDialog'
import { SnapshotSlotRow } from './SnapshotSlotRow'
import type { ConsoleSnapshotSlot } from './types'
import { useConsoleSnapshotActions } from './useConsoleSnapshotActions'
import { useConsoleSnapshots } from './useConsoleSnapshots'
import { MixingNotice } from '../../components/MixingNotice'
import { useMixerTraits } from '../../hooks/useMixerTraits'
import { useMixingConsole } from '../../hooks/useMixingConsole'

type Asking =
  | { kind: 'load' | 'delete' | 'scope'; slot: ConsoleSnapshotSlot }
  | { kind: 'save'; slot: number; fixed: boolean }
  | null

/**
 * The console's own scenes. An X Air's 64 snapshots: the saved ones with
 * Load (a backup is kept, and Undo puts the mix back), Save here, Rename and
 * Delete; the empty ones folded away. A WING's open show: its scenes, to
 * load. Not Church Hub's configurations.
 */
export function SnapshotsSection() {
  const { t } = useTranslation('mixing')
  const traits = useMixerTraits()
  if (!traits?.ownScenes) {
    return (
      <EmptyState
        icon={Camera}
        title={t('routingFx.snapshots.onlyXair')}
        panel
        testId="mixing-console-snapshots-unsupported"
      />
    )
  }
  return <SnapshotSlots />
}

function SnapshotSlots() {
  const { t } = useTranslation('mixing')
  const { canControl, canSetup } = useMixingConsole()
  const snapshots = useConsoleSnapshots()
  const actions = useConsoleSnapshotActions()
  const [asking, setAsking] = useState<Asking>(null)
  const [showEmpty, setShowEmpty] = useState(false)

  if (snapshots.isLoading) {
    return (
      <p className="text-sm text-fg-hint">{t('routingFx.snapshots.reading')}</p>
    )
  }
  if (!snapshots.data) {
    return (
      <MixingNotice testId="mixing-console-snapshots-error">
        {t('routingFx.snapshots.unavailable')}
      </MixingNotice>
    )
  }
  const { slots, lastLoaded, show } = snapshots.data
  // A WING's scenes are named and saved on it: here they are listed and loaded.
  const isShow = show !== null
  const saved = isShow ? slots : slots.filter((s) => s.name)
  const empty = isShow ? [] : slots.filter((s) => !s.name)
  const firstEmpty = empty[0]?.slot ?? 1
  const close = () => setAsking(null)

  return (
    <div data-testid="mixing-console-snapshots" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          {show && (
            <p
              className="truncate text-sm font-medium text-fg"
              data-testid="mixing-console-snapshots-show"
            >
              {t('routingFx.snapshots.openShow', { name: show })}
            </p>
          )}
          <p
            className="text-sm text-fg-label"
            data-testid="mixing-console-snapshots-last"
          >
            {lastLoaded
              ? t('routingFx.snapshots.lastLoaded', {
                  slot: lastLoaded.slot,
                  name: lastLoaded.name,
                })
              : t(
                  isShow
                    ? 'routingFx.snapshots.noSceneLoaded'
                    : 'routingFx.snapshots.noneLoaded',
                )}
          </p>
        </div>
        {canControl && !isShow && (
          <Button
            variant="raised"
            className="h-11 md:h-8"
            onClick={() =>
              setAsking({ kind: 'save', slot: firstEmpty, fixed: false })
            }
            data-testid="mixing-console-snapshots-save"
          >
            {t('routingFx.snapshots.saveMix')}
          </Button>
        )}
      </div>

      <div className="rounded-xl border border-line bg-panel">
        {saved.length === 0 ? (
          <p className="px-3 py-3 text-sm text-fg-hint">
            {t(
              isShow
                ? 'routingFx.snapshots.noShow'
                : 'routingFx.snapshots.noneSaved',
            )}
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {saved.map((slot) => (
              <SnapshotSlotRow
                key={slot.slot}
                slot={slot}
                isLast={lastLoaded?.slot === slot.slot}
                canControl={canControl && !isShow}
                canLoad={canSetup}
                loading={
                  !actions.load.isPending
                    ? null
                    : actions.load.variables === slot.slot
                      ? 'this'
                      : 'other'
                }
                onLoad={() => setAsking({ kind: 'load', slot })}
                onSave={() =>
                  setAsking({ kind: 'save', slot: slot.slot, fixed: true })
                }
                onRename={(name) =>
                  actions.rename.mutate({ slot: slot.slot, name })
                }
                onScope={() => setAsking({ kind: 'scope', slot })}
                onDelete={() => setAsking({ kind: 'delete', slot })}
              />
            ))}
          </ul>
        )}
        {empty.length > 0 && (
          <div className="border-t border-line">
            <button
              type="button"
              onClick={() => setShowEmpty(!showEmpty)}
              aria-expanded={showEmpty}
              data-testid="mixing-console-snapshots-empty-toggle"
              className="flex h-10 w-full items-center gap-2 rounded-b-xl px-3 text-sm text-fg-label hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus max-md:h-11"
            >
              {showEmpty ? (
                <ChevronDown className="h-4 w-4" strokeWidth={1.5} />
              ) : (
                <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
              )}
              {t('routingFx.snapshots.emptySlots', { count: empty.length })}
            </button>
            {showEmpty && (
              <ul className="flex flex-wrap gap-1 px-3 pb-3">
                {empty.map((slot) => (
                  <li key={slot.slot}>
                    <button
                      type="button"
                      disabled={!canControl}
                      onClick={() =>
                        setAsking({
                          kind: 'save',
                          slot: slot.slot,
                          fixed: true,
                        })
                      }
                      data-tooltip={t('routingFx.snapshots.saveInto', {
                        slot: slot.slot,
                      })}
                      aria-label={t('routingFx.snapshots.saveInto', {
                        slot: slot.slot,
                      })}
                      data-testid={`mixing-console-snapshot-empty-${slot.slot}`}
                      className="h-8 min-w-8 rounded-md bg-field px-2 text-xs tabular-nums text-fg-hint hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-default max-md:h-11 max-md:min-w-11"
                    >
                      {slot.slot}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={asking?.kind === 'load'}
        title={t('routingFx.snapshots.loadTitle', {
          name: asking?.kind === 'load' ? asking.slot.name : '',
        })}
        message={t(
          isShow
            ? 'routingFx.snapshots.loadSceneMessage'
            : 'routingFx.snapshots.loadMessage',
        )}
        confirmLabel={t('routingFx.snapshots.load')}
        onConfirm={() => {
          if (asking?.kind === 'load') actions.load.mutate(asking.slot.slot)
          close()
        }}
        onCancel={close}
        testId="mixing-console-snapshot-load-dialog"
      />
      <ConfirmModal
        isOpen={asking?.kind === 'delete'}
        title={t('routingFx.snapshots.deleteTitle', {
          name: asking?.kind === 'delete' ? asking.slot.name : '',
        })}
        message={t('routingFx.snapshots.deleteMessage')}
        confirmLabel={t('routingFx.snapshots.delete')}
        variant="danger"
        onConfirm={() => {
          if (asking?.kind === 'delete') actions.remove.mutate(asking.slot.slot)
          close()
        }}
        onCancel={close}
        testId="mixing-console-snapshot-delete-dialog"
      />
      <ScopeDialog
        slot={asking?.kind === 'scope' ? asking.slot : null}
        onSave={(slot, scope) => {
          actions.scope.mutate({ slot, scope })
          close()
        }}
        onCancel={close}
      />
      <SaveSnapshotDialog
        slot={asking?.kind === 'save' ? asking.slot : null}
        fixed={asking?.kind === 'save' && asking.fixed}
        slots={slots}
        onSave={(slot, name) => {
          actions.save.mutate({ slot, name })
          close()
        }}
        onCancel={close}
      />
    </div>
  )
}
