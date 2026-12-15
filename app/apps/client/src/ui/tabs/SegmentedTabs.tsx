import type { ReactNode } from 'react'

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
 * rest, so long names ("Prezentări") stay whole next to short ones.
 */
export function SegmentedTabs({
  tabs,
  activeId,
  onChange,
  testIdPrefix,
}: SegmentedTabsProps) {
  return (
    <div role="tablist" className="flex gap-1 p-1 rounded-lg bg-field">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={tab.id === activeId}
          data-testid={`${testIdPrefix}-${tab.id}`}
          onClick={() => onChange(tab.id)}
          className={`flex flex-auto min-w-0 items-center justify-center gap-1.5 px-1.5 py-2 touch:min-h-11 rounded-md text-sm font-medium transition-colors ${
            tab.id === activeId
              ? 'bg-selected text-fg'
              : 'text-fg-label hover:text-fg'
          }`}
        >
          <span className="min-w-0 truncate">{tab.title}</span>
          {tab.badge}
        </button>
      ))}
    </div>
  )
}
