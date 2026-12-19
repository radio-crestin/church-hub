import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ChangeRow } from './ChangeRow'
import { useUndoMixChange } from '../../hooks/useUndoMixChange'
import { MixerTag } from '../../mixers/components/MixerTag'
import { useActiveMixerId } from '../../mixers/hooks/useActiveMixerId'
import { isOnMixer } from '../../mixers/utils/isOnMixer'
import { pictureSpecs } from '../../shown/utils/pictureSpecs'
import type { MixState, StripTarget } from '../../types'
import { formatClock } from '../../utils/formatClock'
import type { ChangeGroup } from '../../utils/groupChanges'
import { isUndoable } from '../../utils/isUndoable'
import { mixTargetKey } from '../../utils/mixValueKey'
import { reasonText } from '../../utils/reasonText'
import { sourceLabel } from '../../utils/sourceLabel'
import { targetStrip } from '../../utils/targetStrip'

/** Moves on the mixer itself shown before "Show more". */
const CONSOLE_RUN_SHOWN = 3

interface ChangeGroupItemProps {
  group: ChangeGroup
  mix: MixState | undefined
  canUndo: boolean
  /** The selected strip's key (`channel:3`): its changes are highlighted. */
  selectedKey?: string | null
  /** Picked in the Changes view's track: outlined. */
  focused?: boolean
  /** A row's tap selects its strip. */
  onSelectStrip?: (target: StripTarget) => void
}

/** Changes made together: who and when, what for, each change, and Undo all when there are several. */
export function ChangeGroupItem({
  group,
  mix,
  canUndo: canUndoAny,
  selectedKey,
  focused,
  onSelectStrip,
}: ChangeGroupItemProps) {
  const { t, i18n } = useTranslation('mixing')
  const undo = useUndoMixChange()
  const mixerId = useActiveMixerId()
  const [isExpanded, setIsExpanded] = useState(false)
  const [first] = group.changes
  if (!first) return null
  // Another console's changes are written back only once it is connected again.
  const canUndo = canUndoAny && isOnMixer(first, mixerId)
  const undoable = group.changes.filter(isUndoable).length
  const shown =
    group.isConsoleRun && !isExpanded
      ? group.changes.slice(0, CONSOLE_RUN_SHOWN)
      : group.changes
  const hidden = group.changes.length - shown.length
  const pictures = pictureSpecs(
    shown.map((change) => ({
      id: String(change.id),
      target: change.change.target,
      param: change.change.param,
      before: change.before,
      after: change.status === 'skipped' ? change.change.value : change.after,
    })),
  )
  const why = reasonText(first.reason, t, i18n.language)

  return (
    <li
      data-testid="mixing-change-group"
      data-group-id={group.groupId}
      data-focused={focused || undefined}
      className={`border-b border-line py-2 last:border-b-0 ${focused ? '-mx-1 rounded-md px-1 ring-1 ring-line-strong' : ''}`}
    >
      <div className="flex items-center gap-2">
        {first.mixer && (
          <MixerTag
            kind={first.mixer.kind}
            name={first.mixer.name}
            showName={
              first.mixer.kind === 'console' && first.mixer.id !== mixerId
            }
          />
        )}
        <p className="min-w-0 flex-1 truncate text-xs text-fg-hint">
          <span className="tabular-nums">
            {formatClock(first.at, i18n.language)}
          </span>
          {' · '}
          {sourceLabel(first, t)}
          {why && ` · ${why}`}
        </p>
        {canUndo && undoable > 1 && !group.isConsoleRun && (
          <Button
            variant="ghost"
            size="sm"
            disabled={undo.isPending}
            onClick={() => undo.mutate({ target: { groupId: group.groupId } })}
            data-testid="mixing-change-group-undo"
            className="max-md:h-11"
          >
            {t('changes.undoAll', { count: undoable })}
          </Button>
        )}
      </div>
      <ul>
        {shown.map((change) => {
          const strip = targetStrip(change.change.target)
          return (
            <ChangeRow
              key={change.id}
              change={change}
              resets={group.resets[change.id] ?? 0}
              mix={mix}
              canUndo={canUndo && !undo.isPending}
              selected={strip !== null && mixTargetKey(strip) === selectedKey}
              onSelect={
                strip && onSelectStrip ? () => onSelectStrip(strip) : undefined
              }
              onUndo={() => undo.mutate({ target: { changeId: change.id } })}
              picture={pictures.get(String(change.id))}
            />
          )
        })}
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
