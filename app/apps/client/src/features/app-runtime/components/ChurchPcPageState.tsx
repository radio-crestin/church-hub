import { Monitor } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ReconnectToPc } from './ReconnectToPc'
import { isGuestRuntime } from '../service/appRuntime'

interface ChurchPcPageStateProps {
  /** Why the page needs the church computer, in one sentence. */
  reason: string
}

/**
 * A page that runs on the church computer, opened while the app runs in
 * this browser: what it needs, and a way to reach the computer again.
 */
export function ChurchPcPageState({ reason }: ChurchPcPageStateProps) {
  const { t } = useTranslation('common')
  const isGuest = isGuestRuntime()

  return (
    <div
      data-testid="church-pc-page-state"
      className="flex h-full min-h-[20rem] items-center justify-center px-4"
    >
      <div className="flex max-w-md flex-col items-center gap-3 text-center">
        <Monitor className="h-8 w-8 text-fg-label" strokeWidth={1.5} />
        <h1 className="text-base font-medium text-fg">{t('churchPc.title')}</h1>
        <p className="text-sm text-fg-body">{reason}</p>
        <p className="text-sm text-fg-hint">
          {t(isGuest ? 'churchPc.guestHint' : 'churchPc.offHint')}
        </p>
        {!isGuest && <ReconnectToPc size="lg" className="mt-2" />}
      </div>
    </div>
  )
}
