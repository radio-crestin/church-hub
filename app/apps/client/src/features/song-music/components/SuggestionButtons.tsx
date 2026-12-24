import { Check, X } from 'lucide-react'

interface SuggestionButtonsProps {
  confirmLabel: string
  rejectLabel: string
  isBusy: boolean
  onConfirm: () => void
  onReject: () => void
}

const button =
  'flex h-7 w-7 touch:h-11 touch:w-11 shrink-0 items-center justify-center rounded-lg text-fg-label transition-colors hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-50'

/** ✓ and ✕: whether a song and a music file belong together. */
export function SuggestionButtons({
  confirmLabel,
  rejectLabel,
  isBusy,
  onConfirm,
  onReject,
}: SuggestionButtonsProps) {
  return (
    <div
      className="flex shrink-0 items-center"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={onConfirm}
        disabled={isBusy}
        title={confirmLabel}
        aria-label={confirmLabel}
        data-testid="song-suggestion-confirm"
        className={button}
      >
        <Check className="h-4 w-4" strokeWidth={1.5} />
      </button>
      <button
        type="button"
        onClick={onReject}
        disabled={isBusy}
        title={rejectLabel}
        aria-label={rejectLabel}
        data-testid="song-suggestion-reject"
        className={button}
      >
        <X className="h-4 w-4" strokeWidth={1.5} />
      </button>
    </div>
  )
}
