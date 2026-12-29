import { useTranslation } from 'react-i18next'

import { isOpenPage } from '../service/openPage'

/**
 * On a page from the computer's open address: people and codes are managed
 * only from a device that came by a new code (the server refuses it here).
 */
export function NewCodeNote() {
  const { t } = useTranslation('settings')
  if (!isOpenPage()) return null
  return (
    <p
      data-testid="new-code-note"
      className="rounded-lg border border-warning/40 bg-warning-tint p-3 text-sm text-fg-body"
    >
      {t('sections.phones.newCodeNote')}
    </p>
  )
}
