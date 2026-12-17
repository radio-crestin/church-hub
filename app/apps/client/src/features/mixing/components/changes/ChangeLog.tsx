import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ChangeGroupItem } from './ChangeGroupItem'
import { useMixChanges } from '../../hooks/useMixChanges'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixSelection } from '../../hooks/useMixSelection'
import type { ChangeFilter, MixChange, StripTarget } from '../../types'
import { groupChanges } from '../../utils/groupChanges'
import { LoadFailed } from '../LoadFailed'

interface ChangeLogProps {
  /** Only these changes (the agent pane: an agent's); every change when left out. */
  only?: (change: MixChange) => boolean
  /** The Changes view's filter, applied by the server; every change when left out. */
  filter?: ChangeFilter
  /** False while nothing can match (every lane off). */
  enabled?: boolean
  /** The group picked on the track: outlined. */
  focusedGroupId?: string | null
  /** A row's tap selects its strip; the Detail pane follows. */
  onSelectStrip?: (target: StripTarget) => void
  empty: string
  testId: string
}

/**
 * The shared change log, newest first, whoever made it, each with Undo; the
 * selected strip's changes have its grey fill.
 */
export function ChangeLog({
  only,
  filter,
  enabled = true,
  focusedGroupId,
  onSelectStrip,
  empty,
  testId,
}: ChangeLogProps) {
  const { t } = useTranslation('mixing')
  const { mix, canControl } = useMixingConsole()
  const { selectedKey } = useMixSelection()
  const changes = useMixChanges(enabled, filter)
  const all = changes.data?.pages.flatMap((page) => page.changes) ?? []
  const groups = groupChanges(only ? all.filter(only) : all)

  return (
    <div data-testid={testId} className="flex flex-col gap-3">
      {changes.isError ? (
        <LoadFailed
          message={t('changes.loadFailed')}
          onRetry={() => changes.refetch()}
          testId={`${testId}-failed`}
        />
      ) : groups.length === 0 ? (
        <p
          data-testid={`${testId}-empty`}
          className="px-1 text-sm text-fg-hint"
        >
          {enabled && changes.isLoading ? t('changes.loading') : empty}
        </p>
      ) : (
        <ul aria-label={t('changes.title')}>
          {groups.map((group) => (
            <ChangeGroupItem
              key={`${group.groupId}-${group.changes[0]?.id}`}
              group={group}
              mix={mix}
              canUndo={canControl}
              selectedKey={selectedKey}
              focused={group.groupId === focusedGroupId}
              onSelectStrip={onSelectStrip}
            />
          ))}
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
