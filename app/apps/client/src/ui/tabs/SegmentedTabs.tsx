import { type ReactNode, useEffect, useRef } from 'react'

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
  /** Each tab as wide as its name, the track as wide as its tabs. */
  fit?: boolean
  /** The tab list's name, read out ("Rooms"). */
  label?: string
}

/**
 * Tabs side by side in one grey track, the open one raised: a phone's panel
 * switch. Each tab takes the width its name needs plus an equal share of the
 * rest, so long names ("Prezentări") stay whole next to short ones; when the
 * names need more than the track, it scrolls sideways, the open tab in view.
 * `fit` keeps each tab as wide as its name instead (a page's rooms).
 */
export function SegmentedTabs({
  tabs,
  activeId,
  onChange,
  testIdPrefix,
  fit = false,
  label,
}: SegmentedTabsProps) {
  const activeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!activeId) return
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activeId])

  return (
    <div
      role="tablist"
      aria-label={label}
      className={`flex gap-1 overflow-x-auto p-1 rounded-lg bg-field [scrollbar-width:none] ${
        fit ? 'w-fit max-w-full' : ''
      }`}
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
          className={`flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap py-2 touch:min-h-11 rounded-md text-sm font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus ${
            fit ? 'px-3' : 'flex-auto px-1.5'
          } ${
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
