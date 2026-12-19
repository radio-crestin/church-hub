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
 * branding guidelines' own themes), with the colour "G". The others outlined:
 * Apple's white-outlined button on light, its black one on dark.
 */
const MAIN = `h-12 gap-3 bg-fg text-base text-app hover:bg-fg/90`
const OTHER =
  'h-11 gap-2.5 text-sm shadow-[inset_0_0_0_1px_var(--color-line-strong)]'
const OTHER_FILL: Partial<Record<SignInProvider, string>> = {
  apple: 'bg-on-apple text-apple hover:bg-on-apple/90',
}
const OUTLINED = 'text-fg hover:bg-hover'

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
        const spinning = busy && chosen === provider
        const look = main
          ? MAIN
          : `${OTHER} ${OTHER_FILL[provider] ?? OUTLINED}`
        return (
          <button
            key={provider}
            type="button"
            disabled={disabled || busy}
            onClick={() => {
              setChosen(provider)
              onChoose(provider)
            }}
            aria-busy={spinning || undefined}
            className={`inline-flex w-full items-center justify-center rounded-lg font-medium transition-colors duration-150 disabled:cursor-not-allowed ${spinning ? '' : 'disabled:opacity-60'} ${look} ${FOCUS}`}
            data-testid={providerTestId(testId, provider)}
          >
            {spinning ? (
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
