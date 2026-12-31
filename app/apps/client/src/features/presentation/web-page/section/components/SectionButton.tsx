import { Crop, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { SectionDraft } from '../hooks/useSectionDraft'

const PART =
  'flex h-9 items-center justify-center text-sm font-medium transition-colors hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus disabled:opacity-40'

/** Chooses the part of the page the screens show; with one chosen, its X shows all of it. */
export function SectionButton({
  draft,
  hasSection,
  disabled,
}: {
  draft: SectionDraft
  hasSection: boolean
  disabled: boolean
}) {
  const { t } = useTranslation('presentation')
  return (
    <div
      className={`flex shrink-0 overflow-hidden rounded-lg ${hasSection ? 'bg-selected' : 'bg-field'}`}
    >
      <button
        type="button"
        data-testid="web-page-section-start"
        aria-pressed={hasSection}
        disabled={disabled}
        onClick={draft.start}
        className={`${PART} gap-2 rounded-lg px-3 text-fg`}
      >
        <Crop size={18} strokeWidth={1.5} />
        {t('webPage.section.title')}
      </button>
      {hasSection && (
        <button
          type="button"
          data-testid="web-page-section-clear"
          aria-label={t('webPage.section.clear')}
          disabled={draft.isSaving}
          onClick={draft.clear}
          className={`${PART} w-8 rounded-r-lg border-l border-line-strong text-fg-label hover:text-fg`}
        >
          <X size={16} strokeWidth={1.5} />
        </button>
      )}
    </div>
  )
}
