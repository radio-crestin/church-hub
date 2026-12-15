interface SegmentedTab {
  id: string
  title: string
}

interface SegmentedTabsProps {
  tabs: SegmentedTab[]
  activeId: string | undefined
  onChange: (id: string) => void
  /** Each tab's test id is `<testIdPrefix>-<id>`. */
  testIdPrefix: string
}

/** Tabs side by side in one grey track, the open one raised: a phone's panel switch. */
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
          className={`flex-1 min-w-0 truncate px-2 py-2 touch:min-h-11 rounded-md text-sm font-medium transition-colors ${
            tab.id === activeId
              ? 'bg-selected text-fg'
              : 'text-fg-label hover:text-fg'
          }`}
        >
          {tab.title}
        </button>
      ))}
    </div>
  )
}
