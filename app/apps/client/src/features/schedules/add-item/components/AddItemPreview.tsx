import { Check, Loader2 } from 'lucide-react'
import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'

import type { AddItemMatch } from '../types'

interface AddItemPreviewProps {
  match: AddItemMatch
  /** It is added as soon as it is found whole. */
  isWaiting?: boolean
  onAdd: () => void
  addRef?: Ref<HTMLButtonElement>
}

/** What was found, to look at, with Add under it. */
export function AddItemPreview({
  match,
  isWaiting = false,
  onAdd,
  addRef,
}: AddItemPreviewProps) {
  const { t } = useTranslation('common')

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className="@container min-h-0 flex-1 overflow-y-auto scrollbar-thin p-4"
        data-testid="add-schedule-item-preview"
      >
        <h3 className="text-base font-semibold text-fg [overflow-wrap:anywhere]">
          {match.title}
        </h3>
        {(match.detail || match.keyLine) && (
          <p className="flex flex-wrap gap-x-2 text-xs text-fg-hint [overflow-wrap:anywhere]">
            {match.detail && <span>{match.detail}</span>}
            {match.keyLine && (
              <span className="font-medium text-key">{match.keyLine}</span>
            )}
          </p>
        )}
        {/* Another one is another preview, its own page and pictures included. */}
        <div key={match.key} className="pt-3">
          {match.preview}
        </div>
      </div>
      <div className="flex shrink-0 justify-end border-t border-line p-3">
        <button
          type="button"
          ref={addRef}
          onClick={onAdd}
          disabled={isWaiting || !match.adds}
          data-testid="add-schedule-item-preview-add"
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-sm font-medium text-white transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-panel disabled:opacity-50 touch:h-11"
        >
          {isWaiting ? (
            <Loader2 size={16} className="animate-spin" strokeWidth={1.5} />
          ) : (
            <Check size={16} strokeWidth={1.5} />
          )}
          {t('addMenu.button')}
        </button>
      </div>
    </div>
  )
}
