import { Server } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { leavePhoneDemo } from '../service/leavePhoneDemo'

/** Settings › Server connection in the phone's demo church: what it is, and the way out. */
export function PhoneDemoSettings() {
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
        {t('sections.apiUrl.phoneMode.demo.description')}
      </p>
      <Button variant="secondary" size="sm" onClick={leavePhoneDemo}>
        {t('sections.apiUrl.phoneMode.demo.leave')}
      </Button>
    </div>
  )
}
