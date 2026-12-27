import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ChangeRow } from './ChangeRow'
import { LogRow } from './LogRow'
import { SingleChangeLine } from './SingleChangeLine'
import { useUndoMixChange } from '../../hooks/useUndoMixChange'
import { MixerTag } from '../../mixers/components/MixerTag'
import { useActiveMixerId } from '../../mixers/hooks/useActiveMixerId'
import { isOnMixer } from '../../mixers/utils/isOnMixer'
import { ChangePictureSlot } from '../../shown/components/ChangePictureSlot'
import { pictureSpecs } from '../../shown/utils/pictureSpecs'
import type { MixState, StripTarget } from '../../types'
import type { ChangeGroup } from '../../utils/groupChanges'
import { groupTitle } from '../../utils/groupTitle'
import { isUndoable } from '../../utils/isUndoable'
import { mixTargetKey } from '../../utils/mixValueKey'
import { reasonText } from '../../utils/reasonText'
import { sourceLabel } from '../../utils/sourceLabel'
import { targetLabel } from '../../utils/targetLabel'
import { targetStrip } from '../../utils/targetStrip'

interface ChangeGroupRowProps {
  group: ChangeGroup
  mix: MixState | undefined
  canUndo: boolean
  /** The selected strip's key (`channel:3`): its changes are highlighted. */
  selectedKey: string | null
  /** A change's tap selects its strip. */
  onSelectStrip?: (target: StripTarget) => void
}

/**
 * Changes made together as one line with Undo: the change itself, or how
 * many and who made them. A tap opens who, what for, and each change.
 */
export function ChangeGroupRow({
  group,
  mix,
  canUndo: canUndoAny,
  selectedKey,
  onSelectStrip,
}: ChangeGroupRowProps) {
  const { t, i18n } = useTranslation('mixing')
  const undo = useUndoMixChange()
  const mixerId = useActiveMixerId()
  const [isOpen, setIsOpen] = useState(false)
  const { changes } = group
  const [first] = changes
  if (!first) return null

  const single = changes.length === 1
  // Another console's changes are written back only once it is connected again.
  const canUndo = canUndoAny && isOnMixer(first, mixerId)
  const undoable = changes.filter(isUndoable).length
  const strips = changes.map((change) => targetStrip(change.change.target))
  const isSelected = (strip: StripTarget | null) =>
    strip !== null && mixTargetKey(strip) === selectedKey
  const pictures = isOpen
    ? pictureSpecs(
        changes.map((change) => ({
          id: String(change.id),
          target: change.change.target,
          param: change.change.param,
          before: change.before,
          after:
            change.status === 'skipped' ? change.change.value : change.after,
        })),
      )
    : null
  const picture = pictures?.get(String(first.id))
  const why = reasonText(first.reason, t, i18n.language)

  const onToggle = () => {
    setIsOpen((open) => !open)
    const [strip] = strips
    if (single && strip) onSelectStrip?.(strip)
  }
  const row = (
    <LogRow
      at={first.at}
      onToggle={onToggle}
      isOpen={isOpen}
      selected={strips.every(isSelected)}
      toggleTestId={
        single
          ? `mixing-change-${first.id}-select`
          : 'mixing-change-group-toggle'
      }
      action={
        canUndo &&
        undoable > 0 &&
        // Moves on the mixer itself weren't made together: undone one by one, opened.
        (single || !group.isConsoleRun) && (
          <Button
            variant="ghost"
            size="sm"
            disabled={undo.isPending}
            onClick={() =>
              undo.mutate({
                target: single
                  ? { changeId: first.id }
                  : { groupId: group.groupId },
              })
            }
            aria-label={
              single
                ? t('changes.undoLabel', {
                    name: targetLabel(first.change.target, mix, t),
                  })
                : t('changes.undoAll', { count: undoable })
            }
            data-testid={
              single
                ? `mixing-change-${first.id}-undo`
                : 'mixing-change-group-undo'
            }
            className="shrink-0 max-md:h-11"
          >
            {t('changes.undo')}
          </Button>
        )
      }
    >
      {single ? (
        <SingleChangeLine
          change={first}
          resets={group.resets[first.id] ?? 0}
          mix={mix}
        />
      ) : (
        groupTitle(group, mix, t, i18n.language)
      )}
    </LogRow>
  )

  return (
    <li
      data-testid="mixing-change-group"
      data-group-id={group.groupId}
      className="border-b border-line last:border-b-0"
    >
      {single ? (
        <div
          data-testid={`mixing-change-${first.id}`}
          data-selected={isSelected(strips[0] ?? null) || undefined}
        >
          {row}
        </div>
      ) : (
        row
      )}
      {isOpen && (
        <div className="pb-2">
          <p className="flex items-center gap-2 text-xs text-fg-hint">
            <span className="min-w-0 truncate">
              {sourceLabel(first, t)}
              {why && ` · ${why}`}
            </span>
            {first.mixer && (
              <MixerTag
                kind={first.mixer.kind}
                name={first.mixer.name}
                showName={
                  first.mixer.id !==
                  (first.mixer.kind === 'console' ? mixerId : 'virtual')
                }
              />
            )}
          </p>
          {single && picture && <ChangePictureSlot spec={picture} mix={mix} />}
          {!single && (
            <ul className="mt-1">
              {changes.map((change, i) => {
                const strip = strips[i] ?? null
                return (
                  <ChangeRow
                    key={change.id}
                    change={change}
                    resets={group.resets[change.id] ?? 0}
                    mix={mix}
                    canUndo={canUndo && !undo.isPending}
                    selected={isSelected(strip)}
                    onSelect={
                      strip && onSelectStrip
                        ? () => onSelectStrip(strip)
                        : undefined
                    }
                    onUndo={() =>
                      undo.mutate({ target: { changeId: change.id } })
                    }
                    picture={pictures?.get(String(change.id))}
                  />
                )
              })}
            </ul>
          )}
        </div>
      )}
    </li>
  )
}
