import { type RefObject, useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import type { SettingsNavGroupDef } from '../registry'
import {
  type SettingsSearchResult,
  searchSettings,
} from '../search/searchSettings'

interface SettingsSearchResultsProps {
  groups: SettingsNavGroupDef[]
  /** The translation files the settings' names are in. */
  namespaces: string[]
  query: string
  /** Holds the first result, which Enter opens. */
  first: RefObject<SettingsSearchResult | undefined>
  onOpen: (result: SettingsSearchResult) => void
}

/**
 * What the search finds. A page loads only its own texts, so the first letter
 * typed loads the rest, in the app's language and in English; until they are
 * here nothing is shown, never a text's code name.
 */
export function SettingsSearchResults({
  groups,
  namespaces,
  query,
  first,
  onOpen,
}: SettingsSearchResultsProps) {
  const { t, ready } = useTranslation(namespaces, { useSuspense: false })
  const english = useTranslation(namespaces, { useSuspense: false, lng: 'en' })
  const results =
    ready && english.ready
      ? searchSettings(groups, query, t, english.t)
      : undefined

  useEffect(() => {
    first.current = results?.[0]
    return () => {
      first.current = undefined
    }
  })

  if (!results) return null
  return (
    <ul className="space-y-0.5" data-testid="settings-search-results">
      {results.map((result) => (
        <li key={`${result.to}|${result.label}`}>
          <button
            type="button"
            onClick={() => onOpen(result)}
            className="w-full rounded-lg px-2.5 py-1.5 text-left text-fg-label transition-colors hover:bg-hover hover:text-fg"
          >
            <span className="block text-sm font-medium">{result.label}</span>
            <span className="block truncate text-xs text-fg-hint">
              {result.path}
            </span>
          </button>
        </li>
      ))}
      {results.length === 0 && (
        <li className="px-2.5 py-1.5 text-sm text-fg-hint">
          {t('settings:nav.search.noResults', { query: query.trim() })}
        </li>
      )}
    </ul>
  )
}
