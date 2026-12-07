import { AlertTriangle, Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useDelayedFlag } from '~/hooks/useDelayedFlag'

/** A save quicker than this never shows "Saving…". */
const SHOW_SAVING_AFTER_MS = 500

interface StageSaveStatusProps {
  isSaving: boolean
  /** The last save did not reach the server; the edits are still pending. */
  failed: boolean
  onRetry: () => void
}

/**
 * The autosave's state, shown only when it matters: a save that takes a
 * while, or one that failed (with a retry). A saved song shows nothing —
 * saving is what the stage always does, so a permanent "Saved" told nothing.
 */
export function StageSaveStatus({
  isSaving,
  failed,
  onRetry,
}: StageSaveStatusProps) {
  const { t } = useTranslation(['songs', 'common'])
  const showSaving = useDelayedFlag(isSaving, SHOW_SAVING_AFTER_MS)

  if (failed && !isSaving) {
    return (
      <div
        role="alert"
        data-testid="stage-save-failed"
        className="flex min-w-0 items-center gap-2 text-xs text-fg"
      >
        <AlertTriangle
          size={14}
          strokeWidth={1.75}
          className="shrink-0 text-fg-label"
        />
        <span className="truncate">{t('stageEditor.saveFailed')}</span>
        <button
          type="button"
          onClick={onRetry}
          data-testid="stage-save-retry"
          className="h-7 shrink-0 rounded-lg bg-field px-2.5 text-xs font-medium text-fg transition-colors hover:bg-hover"
        >
          {t('common:buttons.retry')}
        </button>
      </div>
    )
  }

  if (!showSaving) return null

  return (
    <div
      data-testid="stage-saving"
      className="flex items-center gap-2 text-xs text-fg-hint"
    >
      <Loader2 size={14} className="animate-spin" />
      {t('stageEditor.saving')}
    </div>
  )
}
