import { Play } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { enterPhoneDemo } from '../service/enterPhoneDemo'

/** With no church computer at hand: the demo church, to try controlling one. */
export function TryDemo() {
  const { t, i18n } = useTranslation('settings')

  return (
    <div className="space-y-2 border-t border-line pt-5 text-center">
      <p className="text-sm text-fg-label">
        {t('sections.apiUrl.demo.question')}
      </p>
      <Button
        variant="outline"
        className="w-full"
        data-testid="phone-try-demo"
        onClick={() => enterPhoneDemo(i18n.resolvedLanguage ?? 'en')}
      >
        <Play strokeWidth={1.5} className="h-4 w-4" />
        {t('sections.apiUrl.demo.try')}
      </Button>
      <p className="text-xs text-fg-hint">{t('sections.apiUrl.demo.hint')}</p>
    </div>
  )
}
