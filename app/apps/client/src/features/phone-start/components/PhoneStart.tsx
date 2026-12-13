import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ApiUrlSetup } from '~/features/api-url-config'
import { PhoneStartChoices } from './PhoneStartChoices'
import { chooseGuest } from '../service/phoneMode'
import { shownTheme } from '../utils/shownTheme'

interface PhoneStartProps {
  /** A way to start was chosen: the app starts on it. */
  onComplete: () => void
}

/**
 * What the phone app opens on with no church computer set: use it without
 * an account, or connect to the church's computer (where the demo church
 * can be tried instead).
 */
export function PhoneStart({ onComplete }: PhoneStartProps) {
  const { i18n } = useTranslation()
  const [connecting, setConnecting] = useState(false)

  if (connecting) {
    return (
      <ApiUrlSetup
        onComplete={onComplete}
        onBack={() => setConnecting(false)}
      />
    )
  }

  return (
    <PhoneStartChoices
      onUseWithoutAccount={() => {
        chooseGuest({
          language: i18n.resolvedLanguage ?? 'en',
          theme: shownTheme(),
        })
        onComplete()
      }}
      onConnect={() => setConnecting(true)}
    />
  )
}
