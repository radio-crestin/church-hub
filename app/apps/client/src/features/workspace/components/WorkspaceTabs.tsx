import { useRef, useState } from 'react'

import { SegmentedTabs } from '~/ui/tabs'
import { useIsStuck } from '../hooks/useIsStuck'
import type { WorkspacePanel } from '../types'

interface WorkspaceTabsProps {
  panels: WorkspacePanel[]
  /** The open tab, when the page picks it (see Workspace's `activeTab`). */
  activeTab?: string
  onActiveTabChange?: (id: string) => void
  className?: string
}

/**
 * A workspace on a phone: `pinned` panels (the preview) stay at the top of the
 * screen while the page scrolls, under the page's header when it has one
 * (`--page-header-height`, see PageHeader), and every other panel is one tab
 * under them, so each one has the whole width instead of a long stack.
 *
 * Once the page scrolls past its top, the pinned area carries
 * `data-stuck="true"`: a pinned panel can shrink itself with the
 * `group-data-[stuck=true]/pinned:` variants, keeping what is live in view
 * while giving the room back to the tab below.
 */
export function WorkspaceTabs({
  panels,
  activeTab,
  onActiveTabChange,
  className = '',
}: WorkspaceTabsProps) {
  const pinned = panels.filter((panel) => panel.pinned)
  const tabs = panels.filter((panel) => !panel.pinned)
  const [ownActiveId, setOwnActiveId] = useState(tabs[0]?.id)
  const activeId = activeTab ?? ownActiveId
  const setActiveId = onActiveTabChange ?? setOwnActiveId
  const active = tabs.find((panel) => panel.id === activeId) ?? tabs[0]

  const sentinelRef = useRef<HTMLDivElement>(null)
  const pinnedRef = useRef<HTMLDivElement>(null)
  const stuck = useIsStuck(sentinelRef, pinnedRef)

  return (
    <div
      // Shrinking the pinned area shortens the page. It must not end up back at
      // its top, where the area grows again: too short to scroll, or moved
      // there by the browser holding the content under it still.
      className={`flex flex-col [overflow-anchor:none] ${stuck ? 'min-h-dvh' : ''} ${className}`}
    >
      <div ref={sentinelRef} aria-hidden="true" className="h-px -mb-px" />
      <div
        ref={pinnedRef}
        data-stuck={stuck}
        data-sticky-header=""
        data-testid="workspace-pinned"
        className="group/pinned sticky top-(--page-header-height,0px) z-20 -mx-3 px-3 pb-2 bg-app flex flex-col gap-2"
      >
        {pinned.map((panel) => (
          <div
            key={panel.id}
            data-testid={`workspace-panel-${panel.id}`}
            className="min-w-0"
          >
            {panel.render()}
          </div>
        ))}
        {tabs.length > 1 && (
          <SegmentedTabs
            tabs={tabs.map(({ id, title, icon, tabBadge }) => ({
              id,
              title,
              icon,
              badge: tabBadge,
            }))}
            activeId={active?.id}
            onChange={setActiveId}
            testIdPrefix="workspace-tab"
          />
        )}
      </div>
      {active && (
        <div
          role="tabpanel"
          data-testid={`workspace-panel-${active.id}`}
          data-below-pinned
          // At least the height the page has left, for a tab with little in it.
          className="flex min-w-0 flex-1 flex-col *:shrink-0 *:grow"
        >
          {active.render()}
        </div>
      )}
    </div>
  )
}
