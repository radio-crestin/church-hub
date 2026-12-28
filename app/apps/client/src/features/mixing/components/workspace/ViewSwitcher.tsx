import type { KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { useVisibleMixingViews } from '../../hooks/useVisibleMixingViews'
import type { MixingView } from '../../types'
import { MIXING_VIEWS } from '../../utils/isMixingView'

interface ViewSwitcherProps {
  value: MixingView
  onChange: (view: MixingView) => void
}

/**
 * The views as a segmented control, where no sidebar shows them (a phone, a
 * page's own window): arrow keys move along it, 1-7 open one from anywhere;
 * on a phone, a row of its own that scrolls sideways, each view one tap
 * away. Agents shows only to who may watch the terminals.
 */
export function ViewSwitcher({ value, onChange }: ViewSwitcherProps) {
  const { t } = useTranslation('mixing')
  const views = useVisibleMixingViews(value)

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
      aria-label={t('sidebar:mixingViews.label')}
      onKeyDown={onKeyDown}
      data-bar-part="views"
      className="flex shrink-0 gap-1 rounded-lg bg-field p-1 max-md:w-full max-md:overflow-x-auto max-md:[scrollbar-width:none]"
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
          data-tooltip={t('sidebar:mixingViews.shortcut', {
            view: t(`sidebar:mixingViews.${view}`),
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
          {t(`sidebar:mixingViews.${view}`)}
        </button>
      ))}
    </div>
  )
}
