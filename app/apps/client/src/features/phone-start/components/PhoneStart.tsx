import { lazy, Suspense } from 'react'
import { useTranslation } from 'react-i18next'

import { ApiUrlSetup } from '~/features/api-url-config'
import { useHistoryState } from '~/hooks/useHistoryState'
import { PhoneStartChoices } from './PhoneStartChoices'
import { enterPhoneDemo } from '../service/enterPhoneDemo'

/** The read-only browse: its code (and the web app's song pages) load on the tap. */
const PhoneBrowse = lazy(() =>
  import('~/features/phone-browse').then(({ PhoneBrowse }) => ({
    default: PhoneBrowse,
  })),
)

type View = 'start' | 'connect' | 'browse'

interface PhoneStartProps {
  /** A church computer was connected: the app starts on it. */
  onComplete: () => void
}

/**
 * What the phone app opens on with no church computer set: connect to it
 * (its QR code), after which the phone is the usual app; or, without one,
 * read Church Hub's public songs and the Bible, or try the demo church.
 * Each view is a step in the page's history, so the phone's Back works.
 */
export function PhoneStart({ onComplete }: PhoneStartProps) {
  const { i18n } = useTranslation()
  const [view, open, back] = useHistoryState<View>('phoneStart', 'start')

  if (view === 'connect') {
    return <ApiUrlSetup onComplete={onComplete} onBack={back} />
  }
  if (view === 'browse') {
    return (
      <Suspense fallback={null}>
        <PhoneBrowse onBack={back} />
      </Suspense>
    )
  }
  return (
    <PhoneStartChoices
      onConnect={() => open('connect')}
      onBrowse={() => open('browse')}
      onTryDemo={() => enterPhoneDemo(i18n.resolvedLanguage ?? 'en')}
    />
  )
}
