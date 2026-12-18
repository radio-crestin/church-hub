import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'

import { ActionMenu, type ActionMenuItem } from '~/ui/menu'

interface AgentPaneSectionProps {
  id: string
  title: string
  open: boolean
  onToggle: () => void
  /** Beside the title while it is collapsed: where it stands, in a few words. */
  summary?: ReactNode
  menuLabel: string
  menu: ActionMenuItem[]
  /** Open, it takes the room its half has left (a chat). */
  fill?: boolean
  children: ReactNode
}

/** One of the agent pane's sections: its title folding it open and shut, its Arrange menu, then what it holds. */
export function AgentPaneSection({
  id,
  title,
  open,
  onToggle,
  summary,
  menuLabel,
  menu,
  fill = false,
  children,
}: AgentPaneSectionProps) {
  const fills = fill && open
  const bodyId = `mixing-agent-section-${id}-body`
  return (
    <section
      data-testid={`mixing-agent-section-${id}`}
      data-open={open}
      aria-label={title}
      className={`flex flex-col gap-2 border-b border-line pb-3 last:border-b-0 last:pb-0 ${fills ? 'flex-1' : 'shrink-0'}`}
    >
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={onToggle}
          data-testid={`mixing-agent-section-${id}-toggle`}
          className="-ml-1 flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-lg px-1 text-left text-sm font-semibold text-fg hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11"
        >
          <ChevronRight
            aria-hidden="true"
            strokeWidth={1.5}
            className={`h-4 w-4 shrink-0 text-fg-label ${open ? 'rotate-90' : ''}`}
          />
          <span className="shrink-0">{title}</span>
          {!open && summary && (
            <span className="min-w-0 truncate text-xs font-normal text-fg-hint">
              {summary}
            </span>
          )}
        </button>
        <ActionMenu
          items={menu}
          label={menuLabel}
          size="compact"
          testId={`mixing-agent-section-${id}-menu`}
        />
      </div>
      {open && (
        <div
          id={bodyId}
          className={`flex flex-col gap-3 ${fills ? 'flex-1' : ''}`}
        >
          {children}
        </div>
      )}
    </section>
  )
}
