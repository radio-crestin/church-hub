import { useTranslation } from 'react-i18next'

import { ApiUrlSetup } from '~/features/api-url-config'
import { useHistoryState } from '~/hooks/useHistoryState'
import { PhoneStartChoices } from './PhoneStartChoices'
import { enterPhoneDemo } from '../service/enterPhoneDemo'

type View = 'start' | 'connect'

interface PhoneStartProps {
  /** A church computer was connected: the app starts on it. */
  onComplete: () => void
}

/**
 * What the phone app opens on with no church computer set: connect to it
 * (the camera opens on its QR code at once, the address typed instead on
 * request), after which the phone is the usual app; or, without one,
 * try the demo church. Each view is a step in the page's history, so the
 * phone's Back works.
 */
export function PhoneStart({ onComplete }: PhoneStartProps) {
  const { i18n } = useTranslation()
  const [view, open, back] = useHistoryState<View>('phoneStart', 'start')

  if (view === 'connect') {
    return <ApiUrlSetup onComplete={onComplete} onBack={back} scanAtStart />
  }
  return (
    <PhoneStartChoices
      onConnect={() => open('connect')}
      onTryDemo={() => enterPhoneDemo(i18n.resolvedLanguage ?? 'en')}
    />
  )
}
