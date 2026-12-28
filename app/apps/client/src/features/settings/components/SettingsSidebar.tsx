import { useLocation } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'

import { SettingsNavGroup } from './SettingsNavGroup'
import { SettingsSearch } from './SettingsSearch'
import { useSettingsVisibilityContext } from '../hooks/useSettingsVisibilityContext'
import { getVisibleGroups } from '../registry'

/**
 * The settings category rail: a search over every setting the user may see,
 * then every permission-visible group, which the search results replace while
 * it holds a query. The open page's row scrolls into view: a link from
 * elsewhere may open one far down the rail.
 */
export function SettingsSidebar() {
  const [query, setQuery] = useState('')
  const groups = getVisibleGroups(useSettingsVisibilityContext())
  const { pathname } = useLocation()
  const rail = useRef<HTMLElement>(null)
  const isPlaced = useRef(false)

  // The first time to the middle, so its neighbours show; then only as far as it takes.
  useEffect(() => {
    const row = rail.current?.querySelector('[aria-current="page"]')
    row?.scrollIntoView({ block: isPlaced.current ? 'nearest' : 'center' })
    isPlaced.current ||= Boolean(row)
  }, [pathname])

  return (
    <nav ref={rail} className="space-y-3 pt-1">
      <SettingsSearch groups={groups} query={query} onQueryChange={setQuery} />
      {!query.trim() &&
        groups.map((group) => (
          <SettingsNavGroup key={group.id} group={group} />
        ))}
    </nav>
  )
}
