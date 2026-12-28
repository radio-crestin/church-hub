import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ChangeGroupRow } from './ChangeGroupRow'
import { MarkerRow } from './MarkerRow'
import { SnapshotRow } from './SnapshotRow'
import { useMixChanges } from '../../hooks/useMixChanges'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixSelection } from '../../hooks/useMixSelection'
import type { MixChange, MixLocator, MixScene, StripTarget } from '../../types'
import { groupChanges } from '../../utils/groupChanges'
import {
  type ChangesItem,
  interleaveMoments,
} from '../../utils/interleaveMoments'
import { isSameDay } from '../../utils/isSameDay'
import { LoadFailed } from '../LoadFailed'

const NO_SNAPSHOTS: MixScene[] = []
const NO_MARKERS: MixLocator[] = []

interface ChangeLogProps {
  /** Only these changes (the agent pane: an agent's); every change when left out. */
  only?: (change: MixChange) => boolean
  /** A row's tap selects its strip; the Detail pane follows. */
  onSelectStrip?: (target: StripTarget) => void
  empty: string
  testId: string
  /** The snapshots and markers among the changes, at their moments (the Changes pane). */
  snapshots?: MixScene[]
  markers?: MixLocator[]
}

/**
 * The shared change log, newest first, a line each, whoever made it, with
 * Undo, and the snapshots and markers to go back to.
 */
export function ChangeLog({
  only,
  onSelectStrip,
  empty,
  testId,
  snapshots = NO_SNAPSHOTS,
  markers = NO_MARKERS,
}: ChangeLogProps) {
  const { t, i18n } = useTranslation('mixing')
  const { mix, canControl, canSetup, isConnected } = useMixingConsole()
  const { selectedKey } = useMixSelection()
  const changes = useMixChanges(true)
  const all = changes.data?.pages.flatMap((page) => page.changes) ?? []
  // While older changes aren't loaded, older snapshots and markers wait with them.
  const oldest = changes.hasNextPage ? (all.at(-1)?.at ?? 0) : 0
  const items = interleaveMoments(
    groupChanges(only ? all.filter(only) : all),
    snapshots.filter((scene) => scene.createdAt >= oldest),
    markers.filter((marker) => marker.at >= oldest),
  )
  const now = Date.now()

  /** The day, above its first line, unless it is today. */
  const dayAbove = (item: ChangesItem, i: number) => {
    const above = items[i - 1]?.at ?? now
    if (isSameDay(item.at, above)) return null
    return (
      <li className="pt-3 pb-1 text-xs text-fg-hint">
        {new Intl.DateTimeFormat(i18n.language, {
          weekday: 'long',
          day: 'numeric',
          month: 'short',
        }).format(item.at)}
      </li>
    )
  }
  const canGoBack = canControl && isConnected

  return (
    <div data-testid={testId} className="flex flex-col gap-3">
      {changes.isError ? (
        <LoadFailed
          message={t('changes.loadFailed')}
          onRetry={() => changes.refetch()}
          testId={`${testId}-failed`}
        />
      ) : items.length === 0 ? (
        <p
          data-testid={`${testId}-empty`}
          className="px-1 text-sm text-fg-hint"
        >
          {changes.isLoading ? t('changes.loading') : empty}
        </p>
      ) : (
        <ul aria-label={t('changes.title')}>
          {items.map((item, i) => {
            const key =
              item.kind === 'group'
                ? `${item.group.groupId}-${item.group.changes[0]?.id}`
                : item.kind === 'snapshot'
                  ? `snapshot-${item.scene.id}`
                  : `marker-${item.marker.id}`
            return (
              <Fragment key={key}>
                {dayAbove(item, i)}
                {item.kind === 'group' && (
                  <ChangeGroupRow
                    group={item.group}
                    mix={mix}
                    canUndo={
                      canControl &&
                      (canSetup ||
                        !item.group.changes.some((change) => change.needsSetup))
                    }
                    selectedKey={selectedKey}
                    onSelectStrip={onSelectStrip}
                  />
                )}
                {item.kind === 'snapshot' && (
                  <SnapshotRow scene={item.scene} canGoBack={canGoBack} />
                )}
                {item.kind === 'marker' && (
                  <MarkerRow
                    marker={item.marker}
                    canEdit={canControl}
                    canGoBack={canGoBack}
                  />
                )}
              </Fragment>
            )
          })}
        </ul>
      )}
      {changes.hasNextPage && (
        <Button
          variant="secondary"
          size="sm"
          disabled={changes.isFetchingNextPage}
          onClick={() => changes.fetchNextPage()}
          className="max-md:h-11"
        >
          {t('changes.older')}
        </Button>
      )}
    </div>
  )
}
