import { Monitor, Smartphone } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AppMark } from '~/ui/brand/AppMark'
import { StartChoice } from './StartChoice'

interface PhoneStartChoicesProps {
  onUseWithoutAccount: () => void
  onConnect: () => void
}

/** The phone's first screen: without an account, or with the church's computer. */
export function PhoneStartChoices({
  onUseWithoutAccount,
  onConnect,
}: PhoneStartChoicesProps) {
  const { t } = useTranslation('settings')

  return (
    <div className="min-h-dvh flex items-center justify-center bg-app px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div data-testid="phone-start" className="w-full max-w-sm space-y-6">
        <div className="space-y-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <AppMark size={24} />
            Church Hub
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-semibold text-fg">
              {t('sections.apiUrl.start.title')}
            </h1>
            <p className="text-sm text-fg-label">
              {t('sections.apiUrl.start.description')}
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <StartChoice
            icon={Smartphone}
            title={t('sections.apiUrl.start.guest.title')}
            hint={t('sections.apiUrl.start.guest.hint')}
            onClick={onUseWithoutAccount}
            testId="phone-start-guest"
          />
          <StartChoice
            icon={Monitor}
            title={t('sections.apiUrl.start.connect.title')}
            hint={t('sections.apiUrl.start.connect.hint')}
            onClick={onConnect}
            testId="phone-start-connect"
          />
        </div>
      </div>
    </div>
  )
}
