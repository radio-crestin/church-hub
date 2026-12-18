import type { KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'
import { TERMINAL_VIEW_PERMISSIONS } from '../../terminals/constants'
import type { MixingView } from '../../types'
import { MIXING_VIEWS } from '../../utils/isMixingView'

interface ViewSwitcherProps {
  value: MixingView
  onChange: (view: MixingView) => void
}

/**
 * The views as a segmented control (arrow keys move along it, 1-8 open one
 * from anywhere); on a phone, a row of its own that scrolls sideways, each
 * view one tap away. Agents shows only to who may watch the terminals.
 */
export function ViewSwitcher({ value, onChange }: ViewSwitcherProps) {
  const { t } = useTranslation('mixing')
  const { hasAnyPermission } = usePermissions()
  const views = MIXING_VIEWS.filter(
    (view) =>
      view !== 'agents' ||
      view === value ||
      hasAnyPermission(TERMINAL_VIEW_PERMISSIONS),
  )

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const index = views.indexOf(value)
    const next = views[(index + step + views.length) % views.length]
    if (next) onChange(next)
    const tabs = event.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')
    tabs[views.indexOf(next ?? value)]?.focus()
  }

  return (
    <div
      role="tablist"
      aria-label={t('views.label')}
      onKeyDown={onKeyDown}
      className="flex shrink-0 gap-1 rounded-lg bg-field p-1 max-md:order-last max-md:w-full max-md:overflow-x-auto max-md:[scrollbar-width:none]"
    >
      {views.map((view) => (
        <button
          key={view}
          type="button"
          role="tab"
          id={`mixing-view-${view}`}
          aria-selected={view === value}
          aria-controls="mixing-view-panel"
          aria-keyshortcuts={String(MIXING_VIEWS.indexOf(view) + 1)}
          tabIndex={view === value ? 0 : -1}
          title={t('views.shortcut', {
            view: t(`views.${view}`),
            key: MIXING_VIEWS.indexOf(view) + 1,
          })}
          data-testid={`mixing-view-${view}`}
          onClick={(event) => {
            onChange(view)
            event.currentTarget.scrollIntoView({
              block: 'nearest',
              inline: 'nearest',
            })
          }}
          className={`h-11 shrink-0 rounded-md px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus md:h-8 ${
            view === value
              ? 'bg-selected text-fg'
              : 'text-fg-label hover:text-fg'
          }`}
        >
          {t(`views.${view}`)}
        </button>
      ))}
    </div>
  )
}
