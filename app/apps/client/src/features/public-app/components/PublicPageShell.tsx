import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { AppMark } from '~/ui/brand/AppMark'

/**
 * A page of the web app that stands alone (no church open): the app's
 * mark linking home on top, then the page, narrow and centred.
 */
export function PublicPageShell({
  testId,
  children,
}: {
  testId: string
  children: ReactNode
}) {
  const { t } = useTranslation('publicApp')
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
        data-testid={testId}
      >
        {children}
      </main>
    </div>
  )
}
