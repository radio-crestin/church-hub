import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ProviderMark } from './ProviderMark'
import { providerTestId } from './providerTestId'
import type { SignInProvider } from './SignInProvider'

interface ProviderHeroButtonsProps {
  /** The providers to offer; null while they are asked for. */
  providers: SignInProvider[] | null
  onChoose: (provider: SignInProvider) => void
  /** A sign-in is under way: every button waits, the chosen one spinning. */
  busy?: boolean
  disabled?: boolean
  /** Google's button's test id; Apple's and email's are the same with `-apple`, `-email`. */
  testId: string
}

const FOCUS =
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-panel'
/**
 * The first: Google's dark button on light, its light one on dark (its
 * branding guidelines' own themes), with the colour "G". The others outlined.
 */
const MAIN = `h-12 gap-3 rounded-[10px] bg-fg text-base text-app hover:bg-fg/90 ${FOCUS}`
const OTHER = `h-11 gap-2.5 rounded-[10px] text-sm text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)] hover:bg-hover ${FOCUS}`

/** Google first, then the rest in the order they were offered. */
function googleFirst(providers: SignInProvider[]) {
  return [...providers].sort(
    (a, b) => Number(b === 'google') - Number(a === 'google'),
  )
}

/**
 * The sign-in as the one thing a page asks for: "Continue with Google" as a
 * large full-width button, the other providers under it, smaller and
 * outlined. The chosen one spins while the sign-in is open in the browser.
 */
export function ProviderHeroButtons({
  providers,
  onChoose,
  busy = false,
  disabled = false,
  testId,
}: ProviderHeroButtonsProps) {
  // The public pages' own i18next has only this namespace.
  const { t } = useTranslation('publicApp')
  const [chosen, setChosen] = useState<SignInProvider | null>(null)

  if (!providers) return <div aria-busy="true" className="h-12" />
  return (
    <div className="flex flex-col gap-2.5">
      {googleFirst(providers).map((provider, index) => {
        const main = index === 0
        return (
          <button
            key={provider}
            type="button"
            disabled={disabled || busy}
            onClick={() => {
              setChosen(provider)
              onChoose(provider)
            }}
            className={`inline-flex w-full items-center justify-center font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 ${main ? MAIN : OTHER}`}
            data-testid={providerTestId(testId, provider)}
          >
            {busy && chosen === provider ? (
              <Loader2
                aria-hidden="true"
                className={`animate-spin ${main ? 'h-5 w-5' : 'h-4 w-4'}`}
              />
            ) : (
              <ProviderMark
                provider={provider}
                className={main ? 'h-5 w-5' : 'h-4 w-4'}
              />
            )}
            {t(`continueWith.${provider}`)}
          </button>
        )
      })}
    </div>
  )
}
