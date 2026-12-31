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
  isOnScreens,
}: {
  draft: SectionDraft
  hasSection: boolean
  isOnScreens: boolean
}) {
  const { t } = useTranslation('presentation')
  useCloseOnEscape(draft.isSelecting, draft.cancel)
  return (
    <div className="flex flex-col gap-3" data-testid="web-page-section-bar">
      <p className="py-1 text-center text-sm text-fg">
        {t(`webPage.section.${draft.hint}`)}
      </p>
      <SectionUseButton draft={draft} className={WIDE} />
      {isOnScreens && (
        <p className="text-center text-xs text-fg-hint">
          {t('webPage.section.waits')}
        </p>
      )}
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
