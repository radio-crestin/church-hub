import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { AppMark } from '~/ui/brand/AppMark'

interface ViewerNoticeProps {
  /** Keys of `publicApp`'s `watch`. */
  title: 'ended' | 'invalid'
  hint: 'revokedHint' | 'expiredHint' | 'invalidHint'
  /** The way back to the phone app, in it: in place of Church Hub's name. */
  exitButton?: ReactNode
}

/** Why a shared screen shows nothing: its link was revoked, expired, cut short. */
export function ViewerNotice({ title, hint, exitButton }: ViewerNoticeProps) {
  const { t } = useTranslation('publicApp')
  return (
    <div className="min-h-dvh bg-app pb-[env(safe-area-inset-bottom)]">
      <header className="border-b border-line bg-app pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 w-full max-w-2xl items-center px-4">
          {exitButton ?? (
            <span className="flex items-center gap-2 text-sm font-semibold tracking-[-0.01em] text-fg">
              <AppMark size={24} />
              {t('appName')}
            </span>
          )}
        </div>
      </header>
      <main
        data-testid="shared-screen-notice"
        data-notice={hint}
        className="mx-auto flex max-w-sm flex-col items-center gap-3 px-4 py-16 text-center"
      >
        <h1 className="text-base font-semibold text-fg">
          {t(`watch.${title}`)}
        </h1>
        <p className="text-sm text-fg-label">{t(`watch.${hint}`)}</p>
      </main>
    </div>
  )
}
