import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { AppMark } from '~/ui/brand/AppMark'

/** The top of a public video page: whose it is. */
export function VideosHeader({
  church,
  children,
}: {
  church: string | null
  children?: ReactNode
}) {
  const { t } = useTranslation('publicApp')
  return (
    <header className="safe-area-top border-b border-line bg-app">
      <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
        <span className="flex min-w-0 items-center gap-2 text-sm font-semibold tracking-[-0.01em] text-fg">
          <AppMark size={24} className="shrink-0" />
          <span className="truncate">{church ?? t('appName')}</span>
        </span>
        {children}
      </div>
    </header>
  )
}
