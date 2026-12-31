import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import type { ParsedScheduleItem } from '../../utils/parseScheduleText'
import type { Lookalike } from '../types'

interface TextSummaryProps {
  items: ParsedScheduleItem[]
  /** The lines that become blank screens now, not the ones already there. */
  newBlanks: ParsedScheduleItem[]
  lookalikes: ReadonlyMap<string, Lookalike>
  /** Writes these lines as what they look like. */
  onFix: (lines: { lineNumber: number; line: string }[]) => void
}

/**
 * What the text holds, before it is saved: how many entries, which lines
 * become blank screens, and which of those look like a code left out, with the
 * button that adds it. Nothing here stops the operator from saving.
 */
export function TextSummary({
  items,
  newBlanks,
  lookalikes,
  onFix,
}: TextSummaryProps) {
  const { t } = useTranslation('schedules')
  if (items.length === 0) return null

  const blankCount = items.filter(({ type }) => type === 'blank').length
  const found = t('editAsText.preview', { count: items.length })
  const lines = newBlanks.map((item) => ({
    ...item,
    text: item.content || item.notes[0] || '',
    lookalike: item.isCoded ? undefined : lookalikes.get(item.content),
  }))
  const fixes = lines.flatMap(({ lineNumber, lookalike }) =>
    lookalike ? { lineNumber, line: lookalike.line } : [],
  )

  return (
    <div className="space-y-2 text-sm" data-testid="edit-as-text-summary">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-fg" aria-live="polite">
          {blankCount > 0
            ? t('editAsText.previewWithBlank', {
                items: found,
                count: blankCount,
              })
            : found}
        </p>
        {fixes.length > 1 && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => onFix(fixes)}
            data-testid="edit-as-text-fix-all"
          >
            {t('editAsText.fixAll', { count: fixes.length })}
          </Button>
        )}
      </div>
      <ul className="space-y-2">
        {lines.map(({ lineNumber, text, lookalike }) =>
          lookalike ? (
            <li
              key={lineNumber}
              data-testid="edit-as-text-lookalike"
              className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-warning/40 bg-warning-tint px-3 py-2 text-fg-body"
            >
              <span className="min-w-40 flex-1 break-words">
                {t('editAsText.lineError', {
                  line: lineNumber,
                  message: t(
                    lookalike.kind === 'verse'
                      ? 'editAsText.looksLikeVerse'
                      : 'editAsText.looksLikeSong',
                    { text },
                  ),
                })}
              </span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onFix([{ lineNumber, line: lookalike.line }])}
              >
                {t(
                  lookalike.kind === 'verse'
                    ? 'editAsText.makeVerse'
                    : 'editAsText.makeSong',
                )}
              </Button>
            </li>
          ) : (
            text && (
              <li key={lineNumber} className="break-words text-fg-label">
                {t('editAsText.lineError', {
                  line: lineNumber,
                  message: t('editAsText.becomesBlank', { text }),
                })}
              </li>
            )
          ),
        )}
      </ul>
    </div>
  )
}
