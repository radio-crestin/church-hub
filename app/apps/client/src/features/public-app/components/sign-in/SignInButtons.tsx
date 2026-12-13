import { useState } from 'react'

import { ProviderButtons, type SignInProvider } from '~/ui/sign-in'
import { useSignInProviders } from '../../hooks/useSignInProviders'
import { type SignInStart, startWebSignIn } from '../../service/webSignIn'

interface SignInButtonsProps {
  /** What the sign-in is for: back on it after the provider. */
  start?: Partial<SignInStart>
  /** Done before leaving for the provider (signing another account out). */
  beforeStart?: () => Promise<void>
  /** `stack`: one under the other, full width; `row`: in an action row. */
  layout?: 'stack' | 'row'
  /** Google's button's test id; Apple's is the same with `-apple`. */
  testId: string
}

/**
 * The web app's ways to sign in, one button per provider the backend
 * offers: they leave for the provider and come back to what `start` names.
 */
export function SignInButtons({
  start = {},
  beforeStart,
  layout = 'stack',
  testId,
}: SignInButtonsProps) {
  const providers = useSignInProviders()
  const [leaving, setLeaving] = useState(false)

  const signIn = async (provider: SignInProvider) => {
    setLeaving(true)
    await beforeStart?.().catch(() => undefined)
    startWebSignIn(provider, start)
  }

  return (
    <ProviderButtons
      providers={providers}
      onChoose={(provider) => void signIn(provider)}
      busy={leaving}
      layout={layout}
      testId={testId}
    />
  )
}
