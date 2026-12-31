import { Crop, Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useCloseOnEscape } from '~/hooks/useCloseOnEscape'
import { Button } from '~/ui/button'
import { KeyboardShortcutBadge } from '~/ui/kbd'
import type { SectionDraft } from '../hooks/useSectionDraft'

/**
 * In place of the page's own tools while its section is chosen: what to do, and
 * the way out of it. Escape is Cancel's then: the page stays on the screens.
 */
export function SectionBar({ draft }: { draft: SectionDraft }) {
  const { t } = useTranslation('presentation')
  useCloseOnEscape(draft.isSelecting, draft.cancel)
  return (
    <div
      data-testid="web-page-section-bar"
      className="flex min-h-14 flex-wrap items-center gap-2 pb-3"
    >
      <p className="mr-auto flex items-center gap-2 text-sm text-fg">
        <Crop
          size={18}
          strokeWidth={1.5}
          className="shrink-0 text-fg-label"
          aria-hidden
        />
        {draft.section
          ? t('webPage.section.adjust')
          : t('webPage.section.draw')}
      </p>
      <Button variant="raised" onClick={draft.cancel}>
        {t('webPage.section.cancel')}
        <KeyboardShortcutBadge shortcut="Escape" />
      </Button>
      <SectionUseButton draft={draft} />
    </div>
  )
}

/** The only one of the tool's that changes what the screens show, if they show the page. */
export function SectionUseButton({
  draft,
  className,
}: {
  draft: SectionDraft
  className?: string
}) {
  const { t } = useTranslation('presentation')
  return (
    <Button
      data-testid="web-page-section-use"
      disabled={!draft.section || draft.isSaving}
      onClick={draft.use}
      className={className}
    >
      {draft.isSaving && (
        <Loader2 size={16} strokeWidth={1.5} className="animate-spin" />
      )}
      {t('webPage.section.use')}
    </Button>
  )
}
