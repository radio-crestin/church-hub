import { Minus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { PanelHeaderButton } from '~/ui/menu'

interface HideSectionButtonProps {
  /** The section's name: "Hide Bookmarks". */
  title: string
  onHide: () => void
  testId: string
}

/** The last button of a section's header: hides it, as its button in the bar does. */
export function HideSectionButton({
  title,
  onHide,
  testId,
}: HideSectionButtonProps) {
  const { t } = useTranslation('common')
  return (
    <PanelHeaderButton
      onClick={onHide}
      aria-label={t('workspace.hideSection', { title })}
      data-testid={testId}
    >
      <Minus size={14} strokeWidth={1.75} />
    </PanelHeaderButton>
  )
}
