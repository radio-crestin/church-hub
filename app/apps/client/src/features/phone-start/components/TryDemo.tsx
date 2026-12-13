import { Play } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { enterPhoneDemo } from '../service/enterPhoneDemo'

/**
 * With no church computer at hand: the demo church, to try controlling
 * one. It reads its songs from the internet, so offline it says so here.
 */
export function TryDemo() {
  const { t, i18n } = useTranslation('settings')
  const [offline, setOffline] = useState(false)

  const tryDemo = () => {
    setOffline(!navigator.onLine)
    if (navigator.onLine) enterPhoneDemo(i18n.resolvedLanguage ?? 'en')
  }

  return (
    <div className="space-y-2 border-t border-line pt-5 text-center">
      <p className="text-sm text-fg-label">
        {t('sections.apiUrl.demo.question')}
      </p>
      <Button
        variant="outline"
        className="w-full"
        data-testid="phone-try-demo"
        onClick={tryDemo}
      >
        <Play strokeWidth={1.5} className="h-4 w-4" />
        {t('sections.apiUrl.demo.try')}
      </Button>
      <p
        role="status"
        data-testid="phone-demo-note"
        className={`text-xs ${offline ? 'text-fg-body' : 'text-fg-hint'}`}
      >
        {t(
          offline
            ? 'sections.apiUrl.demo.offline'
            : 'sections.apiUrl.demo.hint',
        )}
      </p>
    </div>
  )
}
