import { ProviderButtons, type SignInProvider } from '~/ui/sign-in'
import { useOwnerProviders } from '../hooks/useOwnerProviders'

interface OwnerSignInButtonsProps {
  onSignIn: (provider: SignInProvider) => void
  /** The sign-in is open in the browser: the chosen button spins. */
  waiting: boolean
  disabled?: boolean
  layout?: 'stack' | 'row'
  /** Google's button's test id; Apple's is the same with `-apple`. */
  testId: string
}

/** The Church Hub Cloud sign-in on this PC: one button per provider its sync service offers. */
export function OwnerSignInButtons({
  onSignIn,
  waiting,
  disabled = false,
  layout = 'row',
  testId,
}: OwnerSignInButtonsProps) {
  return (
    <ProviderButtons
      providers={useOwnerProviders()}
      onChoose={onSignIn}
      busy={waiting}
      disabled={disabled}
      layout={layout}
      testId={testId}
    />
  )
}
