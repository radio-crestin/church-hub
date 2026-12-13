import { BookOpen, Play, QrCode } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AppMark } from '~/ui/brand/AppMark'
import { Button } from '~/ui/button'
import { StartChoice } from './StartChoice'

interface PhoneStartChoicesProps {
  onConnect: () => void
  onBrowse: () => void
  onTryDemo: () => void
}

/**
 * The phone's first screen: connecting to the church computer comes
 * first; without one, reading Church Hub's public songs and the Bible, or
 * trying the demo church (online only).
 */
export function PhoneStartChoices({
  onConnect,
  onBrowse,
  onTryDemo,
}: PhoneStartChoicesProps) {
  const { t } = useTranslation('settings')
  const [demoOffline, setDemoOffline] = useState(false)

  const tryDemo = () => {
    setDemoOffline(!navigator.onLine)
    if (navigator.onLine) onTryDemo()
  }

  return (
    <div className="min-h-dvh flex items-center justify-center bg-app px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div data-testid="phone-start" className="w-full max-w-sm space-y-8">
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

        {/* The ways into a church. "Sign in" (Google, Apple) joins the
            computer's QR code here, opening the user's churches. */}
        <div className="space-y-2">
          <Button
            size="lg"
            className="w-full"
            onClick={onConnect}
            data-testid="phone-start-connect"
          >
            <QrCode strokeWidth={1.5} className="h-4 w-4" />
            {t('sections.apiUrl.start.connect.title')}
          </Button>
          <p className="text-center text-xs text-fg-hint">
            {t('sections.apiUrl.start.connect.hint')}
          </p>
        </div>

        <div className="space-y-3">
          <p className="text-sm text-fg-label">
            {t('sections.apiUrl.start.withoutComputer')}
          </p>
          <StartChoice
            icon={BookOpen}
            title={t('sections.apiUrl.start.browse.title')}
            hint={t('sections.apiUrl.start.browse.hint')}
            onClick={onBrowse}
            testId="phone-start-browse"
          />
          <StartChoice
            icon={Play}
            title={t('sections.apiUrl.start.demo.title')}
            hint={t('sections.apiUrl.start.demo.hint')}
            onClick={tryDemo}
            testId="phone-try-demo"
          />
          {demoOffline && (
            <p
              role="status"
              data-testid="phone-demo-note"
              className="text-xs text-fg-body"
            >
              {t('sections.apiUrl.start.demo.offline')}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
