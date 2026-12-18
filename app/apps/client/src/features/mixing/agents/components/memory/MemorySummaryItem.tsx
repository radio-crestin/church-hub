import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import type { MemorySummary } from '../../memoryTypes'

interface MemorySummaryItemProps {
  summary: MemorySummary
  /** Puts it back to the data (after a confirm); null: read-only. */
  onReset: (() => void) | null
}

/** A summary section a person rewrote ("The mixer", "Layout", "The room"): kept as they wrote it until reset. */
export function MemorySummaryItem({
  summary,
  onReset,
}: MemorySummaryItemProps) {
  const { t } = useTranslation('mixing')
  return (
    <section
      data-testid="mixing-memory-summary"
      className="flex flex-wrap items-start gap-2 border-t border-line py-2"
    >
      <div className="min-w-0 flex-1 basis-56">
        <h4 className="text-sm font-medium text-fg">{summary.heading}</h4>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm text-fg-label">
          {summary.text}
        </p>
        <p className="mt-1 text-xs text-fg-hint">
          {t('agents.memory.summaryEdited', { date: summary.editedOn ?? '' })}
          {summary.stale && ` · ${t('agents.memory.summaryStale')}`}
        </p>
      </div>
      {onReset && (
        <Button
          variant="secondary"
          size="sm"
          onClick={onReset}
          data-testid="mixing-memory-summary-reset"
          className="max-md:h-11"
        >
          {t('agents.memory.reset')}
        </Button>
      )}
    </section>
  )
}
