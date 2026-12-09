import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { startWebSignIn } from '../../service/webSignIn'
import { GoogleMark } from '../GoogleMark'

/** What a step needs a Google sign-in for, and the way to it (back on this dialog). */
export function SignInPrompt({ why }: { why: string }) {
  const { t } = useTranslation('churches')
  return (
    <div
      className="space-y-3 rounded-xl border border-line p-4"
      data-testid="join-sign-in"
    >
      <p className="text-sm text-fg-body">{why}</p>
      <Button
        variant="outline"
        className="h-11 w-full md:h-9"
        onClick={() => startWebSignIn({ add: true })}
        data-testid="join-sign-in-button"
      >
        <GoogleMark className="h-4 w-4" />
        {t('signIn.button')}
      </Button>
    </div>
  )
}
