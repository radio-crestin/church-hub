import { ChevronDown } from 'lucide-react'

import { NavEntryLink } from './NavEntryLink'
import type { NavGroup } from './navGroups'

/**
 * A header item that opens a panel of links (src/client/navigation.ts):
 * on hover, click or the keyboard. Without the script it opens on hover
 * and focus, from CSS alone.
 */
export function NavDropdown({ group }: { group: NavGroup }) {
  const panelId = `nav-${group.id}`
  return (
    <li className="nav-dropdown" data-nav-dropdown>
      <button
        type="button"
        className="nav-trigger focus-ring"
        aria-expanded="false"
        aria-controls={panelId}
        data-nav-trigger
      >
        {group.label}
        <ChevronDown
          size={14}
          strokeWidth={1.75}
          aria-hidden="true"
          className="nav-trigger-chevron"
        />
      </button>
      <div
        id={panelId}
        className={`nav-panel nav-panel-${group.id}`}
        data-nav-panel
      >
        <ul className="nav-panel-list">
          {group.entries.map((entry) => (
            <li key={entry.href}>
              <NavEntryLink entry={entry} />
            </li>
          ))}
        </ul>
      </div>
    </li>
  )
}
