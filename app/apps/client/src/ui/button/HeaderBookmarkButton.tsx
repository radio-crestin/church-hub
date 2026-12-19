import { Bookmark } from 'lucide-react'

interface HeaderBookmarkButtonProps {
  isBookmarked: boolean
  onToggle: () => void
  /** Its name, saying what a press does: "Add bookmark" or "Remove bookmark". */
  label: string
  disabled?: boolean
  testId?: string
}

/**
 * The bookmark toggle in a page's top bar, the same on the song page and the
 * Bible: an outline bookmark, filled in the bookmark colour once set.
 */
export function HeaderBookmarkButton({
  isBookmarked,
  onToggle,
  label,
  disabled,
  testId,
}: HeaderBookmarkButtonProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      aria-pressed={isBookmarked}
      aria-label={label}
      title={label}
      data-testid={testId}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg bg-raised shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors enabled:hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 ${
        isBookmarked ? 'text-bookmark' : 'text-fg-label enabled:hover:text-fg'
      }`}
    >
      <Bookmark
        size={16}
        strokeWidth={1.5}
        fill={isBookmarked ? 'currentColor' : 'none'}
      />
    </button>
  )
}
