import { Check, Trash2 } from 'lucide-react'

import { activeRowClass } from './activeRowClass'
import type { SelectOption, SelectValue } from './selectTypes'

interface SelectOptionRowProps<T extends SelectValue> {
  id: string
  option: SelectOption<T>
  isChosen: boolean
  isActive: boolean
  /** The keyboard moved to it (not the pointer). */
  byKeyboard: boolean
  large: boolean
  onPick: () => void
  onHover: () => void
  deleteLabel?: string
  onDelete?: () => void
  testId?: string
}

/**
 * One option: its icon, label and quieter description, its badge and hint,
 * a tick when it's the chosen value. A phone gets 44px rows.
 */
export function SelectOptionRow<T extends SelectValue>({
  id,
  option,
  isChosen,
  isActive,
  byKeyboard,
  large,
  onPick,
  onHover,
  deleteLabel,
  onDelete,
  testId,
}: SelectOptionRowProps<T>) {
  const size = large ? 'min-h-11 text-base' : 'min-h-8 touch:min-h-11 text-sm'
  const state = option.disabled
    ? 'cursor-not-allowed opacity-40'
    : `cursor-pointer ${isChosen ? 'text-fg' : 'text-fg-body'}`
  return (
    <div
      id={id}
      role="option"
      aria-selected={isChosen}
      aria-disabled={option.disabled || undefined}
      data-testid={testId}
      data-value={option.value}
      data-active={isActive || undefined}
      aria-keyshortcuts={onDelete ? 'Delete' : undefined}
      // Keeps focus in the search box (or on the trigger) while picking.
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => !option.disabled && onPick()}
      // A real pointer move: the browser also sends one, without movement,
      // when the list scrolls under a resting pointer during keyboard moves.
      onMouseMove={(event) =>
        (event.movementX || event.movementY) && !isActive && onHover()
      }
      className={`group flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 ${size} ${state} ${activeRowClass(isActive, byKeyboard)}`}
    >
      {option.icon && (
        <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center text-fg-label [&>svg]:h-4 [&>svg]:w-4">
          {option.icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate">{option.label}</span>
        {option.description && (
          <span className="block text-xs text-fg-hint">
            {option.description}
          </span>
        )}
      </span>
      {option.badge}
      {option.hint && (
        <span className="shrink-0 text-xs text-fg-hint">{option.hint}</span>
      )}
      {onDelete && (
        <button
          type="button"
          tabIndex={-1}
          // Inside an option it is the pointer's way; the keyboard's is the Delete key.
          aria-hidden="true"
          aria-label={deleteLabel}
          onClick={(event) => {
            event.stopPropagation()
            onDelete()
          }}
          className="flex shrink-0 items-center justify-center rounded-md p-1 text-fg-hint opacity-0 hover:bg-hover hover:text-fg group-hover:opacity-100 group-data-[active]:opacity-100 touch:min-h-11 touch:min-w-11 touch:opacity-100"
        >
          <Trash2 strokeWidth={1.75} className="h-3.5 w-3.5" />
        </button>
      )}
      <Check
        strokeWidth={1.5}
        aria-hidden="true"
        className={`h-4 w-4 shrink-0 text-fg ${isChosen ? '' : 'invisible'}`}
      />
    </div>
  )
}
