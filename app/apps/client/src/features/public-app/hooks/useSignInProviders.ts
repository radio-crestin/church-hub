import { useEffect, useState } from 'react'

import type { SignInProvider } from '~/ui/sign-in'
import { signInProviders } from '../service/signInProviders'

/** The providers to show a button for; null while the backend is asked. */
export function useSignInProviders(): SignInProvider[] | null {
  const [providers, setProviders] = useState<SignInProvider[] | null>(null)
  useEffect(() => {
    let shown = true
    void signInProviders().then((offered) => {
      if (shown) setProviders(offered)
    })
    return () => {
      shown = false
    }
  }, [])
  return providers
}
