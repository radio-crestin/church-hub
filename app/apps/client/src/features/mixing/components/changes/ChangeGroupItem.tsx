import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ChangeRow } from './ChangeRow'
import { useUndoMixChange } from '../../hooks/useUndoMixChange'
import type { MixState } from '../../types'
import { changeStripKey } from '../../utils/changeStripKey'
import { formatClock } from '../../utils/formatClock'
import type { ChangeGroup } from '../../utils/groupChanges'
import { isUndoable } from '../../utils/isUndoable'
import { sourceLabel } from '../../utils/sourceLabel'

/** Moves on the mixer itself shown before "Show more". */
const CONSOLE_RUN_SHOWN = 3

interface ChangeGroupItemProps {
  group: ChangeGroup
  mix: MixState | undefined
  canUndo: boolean
  /** The selected strip's key (`channel:3`): its changes are highlighted. */
  selectedKey?: string | null
}

/** Changes made together: who and when, what for, each change, and Undo all when there are several. */
export function ChangeGroupItem({
  group,
  mix,
  canUndo,
  selectedKey,
}: ChangeGroupItemProps) {
  const { t, i18n } = useTranslation('mixing')
  const undo = useUndoMixChange()
  const [isExpanded, setIsExpanded] = useState(false)
  const [first] = group.changes
  if (!first) return null
  const undoable = group.changes.filter(isUndoable).length
  const shown =
    group.isConsoleRun && !isExpanded
      ? group.changes.slice(0, CONSOLE_RUN_SHOWN)
      : group.changes
  const hidden = group.changes.length - shown.length

  return (
    <li
      data-testid="mixing-change-group"
      className="border-b border-line py-2 last:border-b-0"
    >
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-xs text-fg-hint">
          <span className="tabular-nums">
            {formatClock(first.at, i18n.language)}
          </span>
          {' · '}
          {sourceLabel(first, t)}
          {first.reason && ` · ${first.reason}`}
        </p>
        {canUndo && undoable > 1 && !group.isConsoleRun && (
          <Button
            variant="ghost"
            size="sm"
            disabled={undo.isPending}
            onClick={() => undo.mutate({ target: { groupId: group.groupId } })}
            data-testid="mixing-change-group-undo"
          >
            {t('changes.undoAll', { count: undoable })}
          </Button>
        )}
      </div>
      <ul>
        {shown.map((change) => (
          <ChangeRow
            key={change.id}
            change={change}
            mix={mix}
            canUndo={canUndo && !undo.isPending}
            selected={
              selectedKey != null && changeStripKey(change) === selectedKey
            }
            onUndo={() => undo.mutate({ target: { changeId: change.id } })}
          />
        ))}
      </ul>
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setIsExpanded(true)}
          className="h-8 rounded-md px-1 text-xs text-fg-label hover:text-fg max-md:h-11 focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
        >
          {t('changes.showMore', { count: hidden })}
        </button>
      )}
    </li>
  )
}
