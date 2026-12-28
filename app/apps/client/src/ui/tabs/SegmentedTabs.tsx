import { type ReactNode, useRef } from 'react'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'

interface SegmentedTab {
  id: string
  title: string
  /** After the title, e.g. how many wait (CountBadge). */
  badge?: ReactNode
}

interface SegmentedTabsProps {
  tabs: SegmentedTab[]
  activeId: string | undefined
  onChange: (id: string) => void
  /** Each tab's test id is `<testIdPrefix>-<id>`. */
  testIdPrefix: string
}

/**
 * Tabs side by side in one grey track, the open one raised: a phone's panel
 * switch. Each tab takes the width its name needs plus an equal share of the
 * rest, so long names ("Prezentări") stay whole next to short ones; when the
 * names need more than the track, it scrolls sideways, the open tab in view.
 */
export function SegmentedTabs({
  tabs,
  activeId,
  onChange,
  testIdPrefix,
}: SegmentedTabsProps) {
  const activeRef = useRef<HTMLButtonElement>(null)
  useEffectOnChange(() => {
    if (!activeId) return
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activeId])

  return (
    <div
      role="tablist"
      className="flex gap-1 overflow-x-auto p-1 rounded-lg bg-field [scrollbar-width:none]"
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          ref={tab.id === activeId ? activeRef : undefined}
          type="button"
          role="tab"
          aria-selected={tab.id === activeId}
          data-testid={`${testIdPrefix}-${tab.id}`}
          onClick={() => onChange(tab.id)}
          className={`flex flex-auto shrink-0 items-center justify-center gap-1.5 whitespace-nowrap px-1.5 py-2 touch:min-h-11 rounded-md text-sm font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus ${
            tab.id === activeId
              ? 'bg-selected text-fg'
              : 'text-fg-label hover:text-fg'
          }`}
        >
          {tab.title}
          {tab.badge}
        </button>
      ))}
    </div>
  )
}
