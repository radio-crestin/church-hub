import { Loader2, Mail } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AppleMark } from './AppleMark'
import { GoogleMark } from './GoogleMark'
import type { SignInProvider } from './SignInProvider'

interface ProviderButtonsProps {
  /** The providers to offer, Apple first; null while they are asked for. */
  providers: SignInProvider[] | null
  onChoose: (provider: SignInProvider) => void
  /** A sign-in is under way: every button waits, the chosen one spinning. */
  busy?: boolean
  disabled?: boolean
  /** `stack`: one under the other, full width; `row`: side by side, in an action row. */
  layout?: 'stack' | 'row'
  /** Google's button's test id; Apple's and email's are the same with `-apple`, `-email`. */
  testId: string
}

/** Apple's own colours (black on light, white on dark), Google's and email's outlined, all alike in size. */
const OUTLINED =
  'bg-transparent text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)] hover:bg-hover'
const LOOK: Record<SignInProvider, string> = {
  apple: 'bg-apple text-on-apple hover:bg-apple/85',
  google: OUTLINED,
  email: OUTLINED,
}
const TEST_ID_SUFFIX: Record<SignInProvider, string> = {
  google: '',
  apple: '-apple',
  email: '-email',
}

function ProviderMark({ provider }: { provider: SignInProvider }) {
  if (provider === 'apple') return <AppleMark className="h-4 w-4" />
  if (provider === 'google') return <GoogleMark className="h-4 w-4" />
  return <Mail className="h-4 w-4" aria-hidden="true" />
}
/** In a row each takes an equal share, side by side while both fit, else one under the other. */
const SIZE = {
  stack: 'h-11 w-full md:h-9',
  row: 'h-11 min-w-[13.5rem] flex-1 basis-0 px-3.5 md:h-8',
}
const WRAP = {
  stack: 'flex flex-col gap-2',
  row: 'flex flex-wrap gap-2',
}

/**
 * "Sign in with Apple", "Sign in with Google" and "Sign in with email",
 * Apple first (Apple's guidelines: no less prominent than any other), each
 * a button of the same size with its provider's mark.
 */
export function ProviderButtons({
  providers,
  onChoose,
  busy = false,
  disabled = false,
  layout = 'stack',
  testId,
}: ProviderButtonsProps) {
  // The public pages' own i18next has only this namespace.
  const { t } = useTranslation('publicApp')
  const [chosen, setChosen] = useState<SignInProvider | null>(null)

  if (!providers) {
    return (
      <div aria-busy="true" className={`${SIZE[layout]} ${WRAP[layout]}`} />
    )
  }
  return (
    <div className={WRAP[layout]}>
      {providers.map((provider) => (
        <button
          key={provider}
          type="button"
          disabled={disabled || busy}
          onClick={() => {
            setChosen(provider)
            onChoose(provider)
          }}
          className={`inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 ${SIZE[layout]} ${LOOK[provider]}`}
          data-testid={`${testId}${TEST_ID_SUFFIX[provider]}`}
        >
          {busy && chosen === provider ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ProviderMark provider={provider} />
          )}
          {t(`signInWith.${provider}`)}
        </button>
      ))}
    </div>
  )
}
