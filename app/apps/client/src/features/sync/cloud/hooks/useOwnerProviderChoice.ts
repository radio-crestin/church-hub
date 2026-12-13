import { useRef, useState } from 'react'

import type { SignInProvider } from '~/ui/sign-in'
import { useOwnerProviders } from './useOwnerProviders'

type SignInWith = (provider: SignInProvider) => void

/**
 * A sign-in asked for by one button (choosing Church Hub Cloud, saving
 * the church's page): straight to the provider when the sync service
 * offers one, else its buttons are shown (`choosing`) and the one chosen
 * signs in.
 */
export function useOwnerProviderChoice() {
  const providers = useOwnerProviders()
  const pending = useRef<SignInWith | null>(null)
  const [choosing, setChoosing] = useState(false)

  const start = (signIn: SignInWith) => {
    if (providers?.length === 1) return signIn(providers[0])
    pending.current = signIn
    setChoosing(true)
  }
  const choose = (provider: SignInProvider) => {
    setChoosing(false)
    pending.current?.(provider)
    pending.current = null
  }

  return { choosing, start, choose }
}
