import type { KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import type { StripTab } from '../../utils/stripTabs'

interface StripTabsProps {
  tabs: StripTab[]
  /** Null while the desk shows one DCA's channels: no tab is open. */
  value: StripTab | null
  onChange: (tab: StripTab) => void
  /** The mute groups on now: a dot on Groups says so from every tab. */
  mutingGroups: number[]
}

/** The desk's tabs, in the control bar: the console's channels, groups, outputs, effects, or all of them. ← → move along them. */
export function StripTabs({
  tabs,
  value,
  onChange,
  mutingGroups,
}: StripTabsProps) {
  const { t } = useTranslation('mixing')
  const muting =
    mutingGroups.length > 0
      ? t('mixer.muteGroups.on', { numbers: mutingGroups.join(', ') })
      : undefined
  const focusable = value ?? tabs[0]

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    // The arrows also move the mixer's strip selection (useWorkspaceShortcuts).
    event.stopPropagation()
    const buttons = [
      ...event.currentTarget.querySelectorAll<HTMLElement>('[role=tab]'),
    ]
    const at = buttons.indexOf(document.activeElement as HTMLElement)
    const next = (at + step + tabs.length) % tabs.length
    onChange(tabs[next])
    buttons[next].focus()
  }

  return (
    <div
      role="tablist"
      aria-label={t('mixer.tabs.label')}
      onKeyDown={onKeyDown}
      data-bar-part="tabs"
      data-testid="mixing-strip-tabs"
      className="flex shrink-0 gap-0.5 max-md:w-full max-md:overflow-x-auto max-md:[scrollbar-width:none]"
    >
      {tabs.map((tab) => (
        <button
          key={tab}
          type="button"
          role="tab"
          aria-selected={tab === value}
          aria-controls="mixing-view-panel"
          tabIndex={tab === focusable ? 0 : -1}
          onClick={() => onChange(tab)}
          aria-description={tab === 'groups' ? muting : undefined}
          data-tooltip={tab === 'groups' ? muting : undefined}
          data-testid={`mixing-strip-tab-${tab}`}
          className={`h-8 shrink-0 rounded-lg px-2 text-sm font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus max-md:h-11 max-md:flex-auto pointer-coarse:h-11 ${
            tab === value
              ? 'bg-selected text-fg'
              : 'text-fg-label hover:bg-hover hover:text-fg'
          }`}
        >
          <span className="relative">
            {t(`mixer.tabs.${tab}`)}
            {/* In the corner: it takes no width, so the bar never moves for it. */}
            {tab === 'groups' && muting && (
              <span
                aria-hidden="true"
                data-testid="mixing-muting-mark"
                className="absolute -top-0.5 -right-1.5 h-1.5 w-1.5 rounded-full bg-warning"
              />
            )}
          </span>
        </button>
      ))}
    </div>
  )
}
