import { ChevronRight, Loader2 } from 'lucide-react'

import type { AddItemResult } from '../types'

export const rowIdOf = ({ key }: AddItemResult) => `add-item-${key}`

interface AddItemRowProps {
  result: AddItemResult
  isPicked: boolean
  /** The whole window's width is its own: what it is stands beside its name. */
  isWide: boolean
  onClick: () => void
  onDoubleClick: () => void
}

/** One line of the add window: a kind of item, or something found. */
export function AddItemRow({
  result,
  isPicked,
  isWide,
  onClick,
  onDoubleClick,
}: AddItemRowProps) {
  const { icon: Icon, title, detail } = result
  const isKind = 'opens' in result

  return (
    <button
      type="button"
      role="option"
      id={rowIdOf(result)}
      aria-selected={isPicked}
      tabIndex={-1}
      // The keyboard stays in the search, for Enter and the arrows.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      data-testid={
        isKind ? `add-schedule-item-${result.key}` : 'add-item-match'
      }
      className={`flex w-full scroll-my-9 items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
        isPicked ? 'bg-selected' : 'hover:bg-hover'
      }`}
    >
      <Icon size={18} strokeWidth={1.5} className="shrink-0 text-fg-label" />
      <span
        className={`min-w-0 flex-1 ${isWide ? 'md:flex md:items-baseline' : ''}`}
      >
        <span
          className={`block truncate text-sm font-medium text-fg ${isWide ? 'md:w-56 md:shrink-0' : ''}`}
        >
          {title}
        </span>
        {detail && (
          <span
            className={`text-xs text-fg-hint ${isWide ? 'line-clamp-2 md:line-clamp-1' : 'block truncate'}`}
          >
            {detail}
          </span>
        )}
      </span>
      {isKind && (
        <ChevronRight
          size={16}
          strokeWidth={1.5}
          className="shrink-0 text-fg-hint"
        />
      )}
      {!isKind && result.isTrying && (
        <Loader2
          size={16}
          strokeWidth={1.5}
          className="shrink-0 animate-spin text-fg-label"
        />
      )}
    </button>
  )
}
