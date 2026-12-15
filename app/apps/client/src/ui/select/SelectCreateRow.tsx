import { Plus } from 'lucide-react'

import { activeRowClass } from './activeRowClass'

interface CreateRowProps {
  id: string
  label: string
  isActive: boolean
  byKeyboard: boolean
  large: boolean
  onPick: () => void
  onHover: () => void
}

/** "Create “…”": adds what was typed as a new option and picks it. */
export function SelectCreateRow({
  id,
  label,
  isActive,
  byKeyboard,
  large,
  onPick,
  onHover,
}: CreateRowProps) {
  return (
    <div
      id={id}
      role="option"
      aria-selected={false}
      data-active={isActive || undefined}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onPick}
      // A real pointer move: the browser also sends one, without movement,
      // when the list scrolls under a resting pointer during keyboard moves.
      onMouseMove={(event) =>
        (event.movementX || event.movementY) && !isActive && onHover()
      }
      className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-fg ${
        large ? 'min-h-11 text-base' : 'min-h-8 touch:min-h-11 text-sm'
      } ${activeRowClass(isActive, byKeyboard)}`}
    >
      <Plus strokeWidth={1.5} className="h-4 w-4 shrink-0 text-fg-label" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </div>
  )
}
