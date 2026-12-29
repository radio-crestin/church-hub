import {
  AudioLines,
  Group,
  LayoutGrid,
  type LucideIcon,
  Mic,
  Speaker,
} from 'lucide-react'
import {
  type KeyboardEvent,
  type ReactNode,
  useLayoutEffect,
  useRef,
} from 'react'
import { useTranslation } from 'react-i18next'

import type { StripTab } from '../../utils/stripTabs'
import { BarMark } from '../workspace/BarMark'

const TAB_ICONS: Record<StripTab, LucideIcon> = {
  channels: Mic,
  groups: Group,
  outputs: Speaker,
  effects: AudioLines,
  all: LayoutGrid,
}

interface StripTabsProps {
  tabs: StripTab[]
  value: StripTab
  onChange: (tab: StripTab) => void
  /** The mute groups on now: a dot on Groups says so from every tab. */
  mutingGroups: number[]
  /** Drawn in the tabs' own place, as wide as they are, so nothing beside or under them moves (one DCA's channels alone). */
  instead?: ReactNode
}

/** The desk's tabs, in the mixer's own bar: the console's channels, groups, outputs, effects, or all of them. ← → move along them. */
export function StripTabs({
  tabs,
  value,
  onChange,
  mutingGroups,
  instead,
}: StripTabsProps) {
  const { t } = useTranslation('mixing')
  const list = useRef<HTMLDivElement>(null)
  const muting =
    mutingGroups.length > 0
      ? t('mixer.muteGroups.on', { numbers: mutingGroups.join(', ') })
      : undefined
  const isCovered = !!instead

  // The keyboard goes on from the tabs when what covered them, with its Back button, is gone.
  useLayoutEffect(() => {
    if (!isCovered) return
    return () => {
      if (document.activeElement !== document.body) return
      list.current?.querySelector<HTMLElement>('[aria-selected=true]')?.focus()
    }
  }, [isCovered])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    // The arrows also move the mixer's strip selection (useWorkspaceShortcuts).
    event.stopPropagation()
    const next = (tabs.indexOf(value) + step + tabs.length) % tabs.length
    onChange(tabs[next])
    event.currentTarget
      .querySelectorAll<HTMLElement>('[role=tab]')
      [next].focus()
  }

  return (
    <div className="relative flex min-w-0 max-md:w-full">
      <div
        ref={list}
        role="tablist"
        aria-label={t('mixer.tabs.label')}
        onKeyDown={onKeyDown}
        data-testid="mixing-strip-tabs"
        className={`flex min-w-0 gap-0.5 overflow-x-auto [scrollbar-width:none] max-md:w-full ${isCovered ? 'invisible' : ''}`}
      >
        {tabs.map((tab) => {
          const Icon = TAB_ICONS[tab]
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={tab === value}
              aria-controls="mixing-view-panel"
              tabIndex={tab === value ? 0 : -1}
              onClick={() => onChange(tab)}
              aria-description={tab === 'groups' ? muting : undefined}
              data-tooltip={tab === 'groups' ? muting : undefined}
              data-testid={`mixing-strip-tab-${tab}`}
              className={`flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus max-md:h-11 max-md:flex-auto pointer-coarse:h-11 ${
                tab === value
                  ? 'bg-selected text-fg'
                  : 'text-fg-label hover:bg-hover hover:text-fg'
              }`}
            >
              <Icon
                aria-hidden="true"
                strokeWidth={1.5}
                className="h-4 w-4 max-md:hidden"
              />
              <span className="relative">
                {t(`mixer.tabs.${tab}`)}
                {tab === 'groups' && muting && (
                  <BarMark className="bg-warning" testId="mixing-muting-mark" />
                )}
              </span>
            </button>
          )
        })}
      </div>
      {instead && (
        <div className="absolute inset-0 flex items-center gap-1">
          {instead}
        </div>
      )}
    </div>
  )
}
