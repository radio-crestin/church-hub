import { useTranslation } from 'react-i18next'

import { useCloseOnEscape } from '~/hooks/useCloseOnEscape'
import { Button } from '~/ui/button'
import { SectionUseButton } from './SectionBar'
import type { SectionDraft } from '../hooks/useSectionDraft'

const WIDE = 'h-12 w-full text-base'

/** Under the picture on a phone while the page's section is chosen, in place of the touchpad. */
export function SectionPhoneBar({
  draft,
  hasSection,
}: {
  draft: SectionDraft
  hasSection: boolean
}) {
  const { t } = useTranslation('presentation')
  useCloseOnEscape(draft.isSelecting, draft.cancel)
  return (
    <div className="flex flex-col gap-3" data-testid="web-page-section-bar">
      <p className="py-1 text-center text-sm text-fg">
        {draft.section
          ? t('webPage.section.adjust')
          : t('webPage.section.draw')}
      </p>
      <SectionUseButton draft={draft} className={WIDE} />
      {hasSection && (
        <Button
          variant="raised"
          data-testid="web-page-section-clear"
          disabled={draft.isSaving}
          onClick={draft.clear}
          className={WIDE}
        >
          {t('webPage.section.clear')}
        </Button>
      )}
      <Button variant="raised" onClick={draft.cancel} className={WIDE}>
        {t('webPage.section.cancel')}
      </Button>
    </div>
  )
}
