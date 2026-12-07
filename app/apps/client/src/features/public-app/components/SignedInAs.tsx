import { useTranslation } from 'react-i18next'

/** Who is signed in on the web app. */
export function SignedInAs({ email }: { email: string }) {
  const { t } = useTranslation('publicApp')
  return (
    <p
      className="break-all text-xs text-fg-hint"
      data-testid="web-signed-in-as"
    >
      {t('login.signedInAs', { email })}
    </p>
  )
}
