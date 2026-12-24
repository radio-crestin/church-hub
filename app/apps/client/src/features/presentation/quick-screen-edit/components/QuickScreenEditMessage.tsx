import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'

interface QuickScreenEditMessageProps {
  children: ReactNode
  onClose: () => void
}

/** Why there is nothing to edit here, in place of the editor. */
export function QuickScreenEditMessage({
  children,
  onClose,
}: QuickScreenEditMessageProps) {
  const { t } = useTranslation('common')
  return (
    <div
      data-testid="quick-screen-edit-message"
      className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center"
    >
      <p className="max-w-md text-sm text-fg-body">{children}</p>
      <Button variant="secondary" onClick={onClose}>
        {t('buttons.close')}
      </Button>
    </div>
  )
}
