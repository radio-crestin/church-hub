import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AppMark } from '~/ui/brand/AppMark'
import { Button } from '~/ui/button/Button'
import { SignInButtons } from './sign-in/SignInButtons'
import type { PublicChurch } from '../service/churchPage'
import { signInWithOnlyProvider } from '../service/signInWithOnlyProvider'
import { endWebSignIn } from '../service/webSession'

const BASE = import.meta.env.BASE_URL

interface NoAccessPageProps {
  church: PublicChurch
  /** The signed-in account, which is no user of the church. */
  email: string
  /** The page under the church's address that was asked for. */
  rest: string
}

/**
 * A church's page someone shared, opened by an account that is none of its
 * users: says so, with the account, and offers another account (signed
 * out, then the backend's only provider or a choice of them; back to the
 * same page) or the church's public page. Nothing of the church loads.
 */
export function NoAccessPage({ church, email, rest }: NoAccessPageProps) {
  const { t } = useTranslation('publicApp')
  const [switching, setSwitching] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const start = { slug: church.slug, rest }

  const useAnotherAccount = async () => {
    setSwitching(true)
    await endWebSignIn().catch(() => undefined)
    if (await signInWithOnlyProvider(start)) return
    setChoosing(true)
    setSwitching(false)
  }

  return (
    <div className="min-h-dvh bg-app pb-[env(safe-area-inset-bottom)]">
      <header className="border-b border-line bg-app safe-area-top">
        <div className="mx-auto flex h-14 w-full max-w-2xl items-center px-4">
          <a
            href="/"
            aria-label={t('homePage')}
            className="flex items-center gap-2 rounded-lg text-sm font-semibold tracking-[-0.01em] text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <AppMark size={24} />
            {t('appName')}
          </a>
        </div>
      </header>
      <main
        className="mx-auto flex max-w-sm flex-col items-center gap-3 px-4 py-16 text-center"
        data-testid="no-access"
      >
        <h1 className="text-base font-semibold text-fg">
          {t('noAccess.title', { church: church.name })}
        </h1>
        <p className="text-sm text-fg-label">
          {t('noAccess.body', { church: church.name })}
        </p>
        <p className="break-all text-sm text-fg" data-testid="no-access-email">
          {email}
        </p>
        <div className="mt-2 flex w-full flex-col gap-2">
          {choosing ? (
            <SignInButtons start={start} testId="no-access-sign-in" />
          ) : (
            <Button
              size="lg"
              className="w-full"
              disabled={switching}
              onClick={() => void useAnotherAccount()}
              data-testid="no-access-other-account"
            >
              {t('noAccess.otherAccount')}
            </Button>
          )}
          <a
            href={`${BASE}${church.slug}`}
            className="flex min-h-11 w-full items-center justify-center rounded-lg px-5 text-sm font-medium text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)] hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            data-testid="no-access-church-page"
          >
            {t('noAccess.churchPage')}
          </a>
        </div>
      </main>
    </div>
  )
}
