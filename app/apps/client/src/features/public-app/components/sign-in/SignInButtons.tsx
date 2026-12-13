import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AppleMark } from './AppleMark'
import { GoogleMark } from './GoogleMark'
import { useSignInProviders } from '../../hooks/useSignInProviders'
import type { SignInProvider } from '../../service/signInProviders'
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

/** Apple's own colours (black on light, white on dark), Google's outlined, both alike in size. */
const LOOK: Record<SignInProvider, string> = {
  apple: 'bg-apple text-on-apple hover:bg-apple/85',
  google:
    'bg-transparent text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)] hover:bg-hover',
}
const SIZE = {
  stack: 'h-11 w-full md:h-9',
  row: 'h-11 px-3.5 md:h-8',
}

/**
 * The ways to sign in the backend offers, Apple first (Apple's guidelines:
 * no less prominent than any other), each a button of the same size with
 * its provider's mark: they leave for the provider and come back to what
 * `start` names.
 */
export function SignInButtons({
  start = {},
  beforeStart,
  layout = 'stack',
  testId,
}: SignInButtonsProps) {
  const { t } = useTranslation('publicApp')
  const providers = useSignInProviders()
  const [leaving, setLeaving] = useState(false)

  const signIn = async (provider: SignInProvider) => {
    setLeaving(true)
    await beforeStart?.().catch(() => undefined)
    startWebSignIn(provider, start)
  }

  const wrap = layout === 'stack' ? 'flex flex-col gap-2' : 'contents'
  if (!providers) {
    return <div aria-busy="true" className={`${SIZE[layout]} ${wrap}`} />
  }
  return (
    <div className={wrap}>
      {providers.map((provider) => (
        <button
          key={provider}
          type="button"
          disabled={leaving}
          onClick={() => void signIn(provider)}
          className={`inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 ${SIZE[layout]} ${LOOK[provider]}`}
          data-testid={provider === 'google' ? testId : `${testId}-apple`}
        >
          {provider === 'apple' ? (
            <AppleMark className="h-4 w-4" />
          ) : (
            <GoogleMark className="h-4 w-4" />
          )}
          {t(`signInWith.${provider}`)}
        </button>
      ))}
    </div>
  )
}
