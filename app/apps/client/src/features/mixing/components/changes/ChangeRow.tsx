import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useChangeText } from '../../hooks/useChangeText'
import { ChangePictureSlot } from '../../shown/components/ChangePictureSlot'
import { PictureToggle } from '../../shown/components/PictureToggle'
import type { PictureSpec } from '../../shown/types'
import type { MixChange, MixState } from '../../types'
import { isUndoable } from '../../utils/isUndoable'

interface ChangeRowProps {
  change: MixChange
  /** How many settings its new effect reset (an effect type change): undone with it. */
  resets?: number
  mix: MixState | undefined
  canUndo: boolean
  /** It sets the selected strip: shown with the selection's grey fill. */
  selected?: boolean
  /** Selects the change's strip (the Changes view); the row is plain text without it. */
  onSelect?: () => void
  onUndo: () => void
  /** The control it changes, drawn before → after when the row is opened. */
  picture?: PictureSpec
}

/** One change of an opened group: what it set, before → after, and Undo, or why it wasn't made. */
export function ChangeRow({
  change,
  resets = 0,
  mix,
  canUndo,
  selected,
  onSelect,
  onUndo,
  picture,
}: ChangeRowProps) {
  const { t } = useTranslation('mixing')
  const [isOpen, setIsOpen] = useState(false)
  const { name, param, values, notes } = useChangeText(change, resets, mix)
  const details = (
    <>
      <p className="truncate text-sm text-fg">
        {name}
        <span className="text-fg-hint">
          {' · '}
          {param}
        </span>
      </p>
      <p className="text-xs tabular-nums text-fg-label">
        {values}
        {notes.map((note) => (
          <span key={note} className="text-fg-hint">
            {` · ${note}`}
          </span>
        ))}
      </p>
    </>
  )

  return (
    <li
      data-testid={`mixing-change-${change.id}`}
      data-selected={selected || undefined}
      className={`-mx-1 rounded-md px-1 py-1 ${selected ? 'bg-selected' : ''}`}
    >
      <div className="flex min-h-8 items-center gap-2 max-md:min-h-9">
        {onSelect ? (
          <button
            type="button"
            onClick={onSelect}
            data-testid={`mixing-change-${change.id}-select`}
            className="-my-1 min-w-0 flex-1 self-stretch rounded-md py-1 text-left focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
          >
            {details}
          </button>
        ) : (
          <div className="min-w-0 flex-1">{details}</div>
        )}
        {picture && (
          <PictureToggle
            isOpen={isOpen}
            name={name}
            onToggle={() => setIsOpen((open) => !open)}
            testId={`mixing-change-${change.id}-picture`}
          />
        )}
        {canUndo && isUndoable(change) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onUndo}
            aria-label={t('changes.undoLabel', {
              name: name,
            })}
            data-testid={`mixing-change-${change.id}-undo`}
            className="max-md:h-11"
          >
            {t('changes.undo')}
          </Button>
        )}
      </div>
      {picture && isOpen && <ChangePictureSlot spec={picture} mix={mix} />}
    </li>
  )
}
