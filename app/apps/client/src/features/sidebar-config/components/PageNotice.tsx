import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { PhoneTopBar } from '~/ui/layout/phone-top-bar'

interface PageNoticeProps {
  /** The page's own name, for a phone's top bar. */
  pageTitle: string
  icon: LucideIcon
  title: string
  hint: string
  /** What the person can do about it. */
  actions: ReactNode
  testId: string
}

/** In place of a custom page's site: why it isn't here, and what to do. */
export function PageNotice({
  pageTitle,
  icon: Icon,
  title,
  hint,
  actions,
  testId,
}: PageNoticeProps) {
  return (
    <div
      data-testid={testId}
      className="flex h-full min-h-[20rem] items-center justify-center px-4"
    >
      <PhoneTopBar title={pageTitle} />
      <div className="flex max-w-md flex-col items-center gap-3 text-center">
        <Icon className="h-8 w-8 text-fg-label" strokeWidth={1.5} />
        <h1 className="text-balance break-words text-base font-medium text-fg">
          {title}
        </h1>
        <p className="text-pretty text-sm text-fg-hint">{hint}</p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {actions}
        </div>
      </div>
    </div>
  )
}
