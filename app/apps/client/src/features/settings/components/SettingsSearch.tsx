import { useNavigate } from '@tanstack/react-router'
import { Search } from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { ClearSearchButton } from '~/ui/search'
import { SettingsSearchResults } from './SettingsSearchResults'
import type { SettingsNavGroupDef } from '../registry'
import { highlightSetting } from '../search/highlightSetting'
import type { SettingsSearchResult } from '../search/searchSettings'
import { settingsNamespaces } from '../search/settingsNamespaces'

interface SettingsSearchProps {
  groups: SettingsNavGroupDef[]
  query: string
  onQueryChange: (query: string) => void
}

/**
 * The search box over the settings rail. While it holds a query the rail
 * shows the matching pages and settings; choosing one opens its page and
 * highlights the setting there.
 */
export function SettingsSearch({
  groups,
  query,
  onQueryChange,
}: SettingsSearchProps) {
  const { t } = useTranslation('settings')
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)
  const first = useRef<SettingsSearchResult>(undefined)
  const isSearching = query.trim() !== ''
  const namespaces = settingsNamespaces(groups)

  const open = async (result: SettingsSearchResult) => {
    await navigate({ to: result.to })
    if (result.setting) highlightSetting(result.setting)
  }

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search
          strokeWidth={1.5}
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-hint"
        />
        <input
          ref={inputRef}
          type="text"
          inputMode="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && first.current) open(first.current)
            if (e.key === 'Escape') onQueryChange('')
          }}
          placeholder={t('nav.search.placeholder')}
          aria-label={t('nav.search.placeholder')}
          data-testid="settings-search"
          className={`h-8 touch:h-11 w-full rounded-[10px] bg-field pl-9 text-sm text-fg outline-none placeholder:text-fg-hint focus:ring-1 focus:ring-inset focus:ring-focus ${
            query ? 'pr-9' : 'pr-3'
          }`}
        />
        {query && (
          <ClearSearchButton
            inputRef={inputRef}
            onClear={() => onQueryChange('')}
          />
        )}
      </div>

      {isSearching && (
        <SettingsSearchResults
          // The hook that loads texts doesn't see its list of files grow.
          key={namespaces.join()}
          groups={groups}
          namespaces={namespaces}
          query={query}
          first={first}
          onOpen={open}
        />
      )}
    </div>
  )
}
