import { Loader2 } from 'lucide-react'

interface LoadMoreButtonProps {
  label: string
  busy: boolean
  onClick: () => void
  testId: string
}

/** Asks for the next page of a list: a quiet full-width button. */
export function LoadMoreButton({
  label,
  busy,
  onClick,
  testId,
}: LoadMoreButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-busy={busy}
      className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-field px-3 text-sm font-medium text-fg-body hover:bg-hover disabled:opacity-60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus md:min-h-9"
      data-testid={testId}
    >
      {busy && <Loader2 strokeWidth={1.5} className="h-4 w-4 animate-spin" />}
      {label}
    </button>
  )
}
