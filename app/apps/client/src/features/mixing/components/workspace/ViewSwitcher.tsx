import type { KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import type { MixingView } from '../../types'
import { MIXING_VIEWS } from '../../utils/isMixingView'

interface ViewSwitcherProps {
  value: MixingView
  onChange: (view: MixingView) => void
}

/**
 * The six views as a segmented control (arrow keys move along it, 1-6 open
 * one from anywhere); on a phone, a list to pick from.
 */
export function ViewSwitcher({ value, onChange }: ViewSwitcherProps) {
  const { t } = useTranslation('mixing')

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const index = MIXING_VIEWS.indexOf(value)
    const next =
      MIXING_VIEWS[(index + step + MIXING_VIEWS.length) % MIXING_VIEWS.length]
    if (next) onChange(next)
    const tabs = event.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')
    tabs[MIXING_VIEWS.indexOf(next ?? value)]?.focus()
  }

  return (
    <>
      <select
        aria-label={t('views.label')}
        value={value}
        onChange={(event) => onChange(event.target.value as MixingView)}
        data-testid="mixing-view-select"
        className="h-11 min-w-0 rounded-[10px] border border-line bg-field px-3 text-base text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus md:hidden"
      >
        {MIXING_VIEWS.map((view) => (
          <option key={view} value={view}>
            {t(`views.${view}`)}
          </option>
        ))}
      </select>
      <div
        role="tablist"
        aria-label={t('views.label')}
        onKeyDown={onKeyDown}
        className="flex shrink-0 gap-1 rounded-lg bg-field p-1 max-md:hidden"
      >
        {MIXING_VIEWS.map((view, index) => (
          <button
            key={view}
            type="button"
            role="tab"
            id={`mixing-view-${view}`}
            aria-selected={view === value}
            aria-controls="mixing-view-panel"
            aria-keyshortcuts={String(index + 1)}
            tabIndex={view === value ? 0 : -1}
            title={t('views.shortcut', {
              view: t(`views.${view}`),
              key: index + 1,
            })}
            data-testid={`mixing-view-${view}`}
            onClick={() => onChange(view)}
            className={`h-8 rounded-md px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus ${
              view === value
                ? 'bg-selected text-fg'
                : 'text-fg-label hover:text-fg'
            }`}
          >
            {t(`views.${view}`)}
          </button>
        ))}
      </div>
    </>
  )
}
