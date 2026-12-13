import { useTranslation } from 'react-i18next'

import { phoneServerMode } from '~/config'
import { Button } from '~/ui/button'
import { leavePhoneMode } from '../service/leavePhoneMode'

/** Above every page of the phone's demo church: nothing is kept, and the way out. */
export function PhoneDemoBar() {
  const { t } = useTranslation('settings')
  if (phoneServerMode() !== 'demo') return null

  return (
    <div
      data-testid="phone-demo-bar"
      className="mx-3 mt-3 flex items-center gap-3 rounded-lg border border-line bg-panel py-1.5 pl-3 pr-1.5 sm:mx-4 md:mx-6"
    >
      <p className="min-w-0 flex-1 text-sm text-fg-body">
        {t('sections.apiUrl.phoneMode.demo.notice')}
      </p>
      <Button variant="secondary" size="sm" onClick={leavePhoneMode}>
        {t('sections.apiUrl.phoneMode.demo.leave')}
      </Button>
    </div>
  )
}
