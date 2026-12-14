import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ChangeRow } from './ChangeRow'
import { useUndoMixChange } from '../../hooks/useUndoMixChange'
import type { MixState } from '../../types'
import { formatClock } from '../../utils/formatClock'
import type { ChangeGroup } from '../../utils/groupChanges'
import { isUndoable } from '../../utils/isUndoable'
import { sourceLabel } from '../../utils/sourceLabel'

interface ChangeGroupItemProps {
  group: ChangeGroup
  mix: MixState | undefined
  canUndo: boolean
}

/** Changes made together: who and when, what for, each change, and Undo all when there are several. */
export function ChangeGroupItem({ group, mix, canUndo }: ChangeGroupItemProps) {
  const { t, i18n } = useTranslation('mixing')
  const undo = useUndoMixChange()
  const [first] = group.changes
  if (!first) return null
  const undoable = group.changes.filter(isUndoable).length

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
        {canUndo && undoable > 1 && (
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
        {group.changes.map((change) => (
          <ChangeRow
            key={change.id}
            change={change}
            mix={mix}
            canUndo={canUndo && !undo.isPending}
            onUndo={() => undo.mutate({ target: { changeId: change.id } })}
          />
        ))}
      </ul>
    </li>
  )
}
