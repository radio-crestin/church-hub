import { LogOut, Play, Smartphone } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { leavePhoneMode } from '../service/leavePhoneMode'
import type { PhoneMode } from '../service/phoneMode'

interface PhoneModeRowProps {
  mode: PhoneMode
  isCollapsed: boolean
}

/**
 * The sidebar's account row on a phone with no church computer: which way
 * it is used (without an account, the demo church), and the way back to
 * the first screen.
 */
export function PhoneModeRow({ mode, isCollapsed }: PhoneModeRowProps) {
  const { t } = useTranslation('settings')
  const title = t(`sections.apiUrl.phoneMode.${mode}.title`)
  const leave = t(`sections.apiUrl.phoneMode.${mode}.leave`)
  const Icon = mode === 'demo' ? Play : Smartphone
  const hideWhenCollapsed = isCollapsed ? 'md:hidden' : ''

  return (
    <button
      type="button"
      onClick={leavePhoneMode}
      aria-label={`${title} · ${leave}`}
      title={isCollapsed ? leave : undefined}
      data-testid="phone-mode-row"
      className={`flex min-h-12 w-full items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-left ring-1 ring-inset ring-line-strong hover:bg-hover focus-visible:outline-none focus-visible:ring-focus md:min-h-13 ${
        isCollapsed ? 'md:justify-center' : ''
      }`}
    >
      <span
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-field"
      >
        <Icon strokeWidth={1.5} className="h-4 w-4 text-fg-label" />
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
