import { Server } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { leavePhoneMode } from '../service/leavePhoneMode'
import type { PhoneMode } from '../service/phoneMode'

/**
 * Settings › Server connection on a phone with no church computer: how it
 * is used now, and the way back to the first screen to connect one.
 */
export function PhoneModeSettings({ mode }: { mode: PhoneMode }) {
  const { t } = useTranslation('settings')

  return (
    <div className="space-y-4" data-testid="phone-mode-settings">
      <div className="flex items-center gap-2">
        <Server strokeWidth={1.5} className="w-4 h-4 text-fg-label" />
        <h3 className="text-base font-semibold text-fg">
          {t('sections.apiUrl.title')}
        </h3>
      </div>
      <p className="text-sm text-fg-label">
        {t(`sections.apiUrl.phoneMode.${mode}.description`)}
      </p>
      <Button variant="secondary" size="sm" onClick={leavePhoneMode}>
        {t(`sections.apiUrl.phoneMode.${mode}.leave`)}
      </Button>
    </div>
  )
}
