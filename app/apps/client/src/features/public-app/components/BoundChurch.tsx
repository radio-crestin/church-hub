import { ArrowRightLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { APP_HOME } from '../service/appHome'

/**
 * This browser already has a church: open it (the control room), or
 * switch to another of the account's churches.
 */
export function BoundChurch({
  churchName,
  onSwitch,
}: {
  churchName: string | undefined
  onSwitch: () => void
}) {
  const { t } = useTranslation('publicApp')
  return (
    <div className="space-y-3" data-testid="web-bound-church">
      <Button
        type="button"
        size="lg"
        className="h-auto min-h-11 w-full py-2.5 text-balance"
        onClick={() => window.location.assign(APP_HOME)}
        data-testid="web-open-church"
      >
        {churchName
          ? t('login.bound.open', { church: churchName })
          : t('login.bound.openUnnamed')}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="w-full"
        onClick={onSwitch}
        data-testid="web-switch-church"
      >
        <ArrowRightLeft strokeWidth={1.5} className="h-4 w-4" />
        {t('login.bound.switch')}
      </Button>
    </div>
  )
}
