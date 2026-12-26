import { LogOut, Play } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { leavePhoneDemo } from '../service/leavePhoneDemo'

/** The sidebar's account row in the phone's demo church: the way back to the first screen. */
export function PhoneDemoRow({ isCollapsed }: { isCollapsed: boolean }) {
  const { t } = useTranslation('settings')
  const title = t('sections.apiUrl.phoneMode.demo.title')
  const leave = t('sections.apiUrl.phoneMode.demo.leave')
  const hideWhenCollapsed = isCollapsed ? 'md:hidden' : ''

  return (
    <button
      type="button"
      onClick={leavePhoneDemo}
      aria-label={`${title} · ${leave}`}
      data-tooltip={isCollapsed ? leave : undefined}
      data-testid="phone-mode-row"
      className={`flex min-h-12 w-full items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-left ring-1 ring-inset ring-line-strong hover:bg-hover focus-visible:outline-none focus-visible:ring-focus md:min-h-13 ${
        isCollapsed ? 'md:justify-center' : ''
      }`}
    >
      <span
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-field"
      >
        <Play strokeWidth={1.5} className="h-4 w-4 text-fg-label" />
      </span>
      <span className={`min-w-0 flex-1 ${hideWhenCollapsed}`}>
        <span className="block truncate text-sm font-medium leading-5 text-fg">
          {title}
        </span>
        <span className="block truncate text-xs leading-4 text-fg-hint">
          {leave}
        </span>
      </span>
      <LogOut
        aria-hidden="true"
        strokeWidth={1.5}
        className={`h-4 w-4 shrink-0 text-fg-label ${hideWhenCollapsed}`}
      />
    </button>
  )
}
