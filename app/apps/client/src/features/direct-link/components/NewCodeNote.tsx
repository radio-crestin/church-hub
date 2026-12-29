import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'

/**
 * On a device whose sign-in others may have copied: people and codes are
 * managed only from one that came by a new code (the server refuses it here).
 */
export function NewCodeNote() {
  const { t } = useTranslation('settings')
  const { needsNewCode } = usePermissions()
  if (!needsNewCode) return null
  return (
    <p
      data-testid="new-code-note"
      className="rounded-lg border border-warning/40 bg-warning-tint p-3 text-sm text-fg-body"
    >
      {t('sections.phones.newCodeNote')}
    </p>
  )
}
