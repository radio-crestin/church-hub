import type { KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import type { MixingTab } from '../types'
import { MIXING_TABS } from '../utils/isMixingTab'

interface MixingTabsProps {
  value: MixingTab
  onChange: (tab: MixingTab) => void
}

/** Service, Mixer, Mixes, Setup: the arrow keys move between them. */
export function MixingTabs({ value, onChange }: MixingTabsProps) {
  const { t } = useTranslation('mixing')

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const index = MIXING_TABS.indexOf(value)
    const next =
      MIXING_TABS[(index + step + MIXING_TABS.length) % MIXING_TABS.length]
    if (next) onChange(next)
    const tabs = event.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')
    tabs[MIXING_TABS.indexOf(next ?? value)]?.focus()
  }

  return (
    <div
      role="tablist"
      aria-label={t('title')}
      onKeyDown={onKeyDown}
      className="flex gap-1 rounded-lg bg-field p-1"
    >
      {MIXING_TABS.map((tab) => (
        <button
          key={tab}
          type="button"
          role="tab"
          id={`mixing-tab-${tab}`}
          aria-selected={tab === value}
          aria-controls="mixing-tabpanel"
          tabIndex={tab === value ? 0 : -1}
          data-testid={`mixing-tab-${tab}`}
          onClick={() => onChange(tab)}
          className={`h-8 touch:h-11 rounded-md px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus ${
            tab === value
              ? 'bg-selected text-fg'
              : 'text-fg-label hover:text-fg'
          }`}
        >
          {t(`tabs.${tab}`)}
        </button>
      ))}
    </div>
  )
}
