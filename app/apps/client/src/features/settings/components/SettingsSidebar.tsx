import { useState } from 'react'

import { SettingsNavGroup } from './SettingsNavGroup'
import { SettingsSearch } from './SettingsSearch'
import { useSettingsVisibilityContext } from '../hooks/useSettingsVisibilityContext'
import { getVisibleGroups } from '../registry'

/**
 * The settings category rail: a search over every setting the user may see,
 * then every permission-visible group, which the search results replace while
 * it holds a query.
 */
export function SettingsSidebar() {
  const [query, setQuery] = useState('')
  const groups = getVisibleGroups(useSettingsVisibilityContext())

  return (
    <nav className="space-y-3 pt-1">
      <SettingsSearch groups={groups} query={query} onQueryChange={setQuery} />
      {!query.trim() &&
        groups.map((group) => (
          <SettingsNavGroup key={group.id} group={group} />
        ))}
    </nav>
  )
}
