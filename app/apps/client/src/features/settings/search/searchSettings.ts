import type { TFunction } from 'i18next'

import { normalizeForSearch } from '~/utils/normalizeForSearch'
import type { SearchableSetting, SettingsNavGroupDef } from '../registry'

export interface SettingsSearchResult {
  /** The setting's label, or the page's when the page itself matched. */
  label: string
  /** "Group › Page" (› "Subpage"), where the result lives. */
  path: string
  to: string
  /** Set when the result is a setting on the page, to highlight it there. */
  setting?: string
}

/**
 * Finds the pages and settings whose labels contain every word of `query`,
 * ignoring case and diacritics. A label matches in the app's language or in
 * English (`tEnglish`), as many type "debug" or "backup" whatever the language;
 * a page or a setting is also found by its `searchWordsKey`.
 * Pages come before their settings, and an item's subpages follow it.
 */
export function searchSettings(
  groups: SettingsNavGroupDef[],
  query: string,
  t: TFunction,
  tEnglish: TFunction,
): SettingsSearchResult[] {
  const words = normalizeForSearch(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const matches = (key: string, wordsKey?: string) =>
    [t, tEnglish].some((translate) => {
      const text = wordsKey
        ? `${translate(key)} ${translate(wordsKey)}`
        : translate(key)
      const folded = normalizeForSearch(text)
      return words.every((word) => folded.includes(word))
    })

  const results: SettingsSearchResult[] = []
  /** The page labelled `pageKey` at `to` if it matches, then its settings. */
  const searchPage = (
    pageKey: string,
    path: string,
    to: string,
    settings: SearchableSetting[] = [],
    searchWordsKey?: string,
  ) => {
    const pageLabel = t(pageKey)
    if (matches(pageKey, searchWordsKey))
      results.push({ label: pageLabel, path, to })
    const seen = new Set([pageLabel])
    for (const setting of settings) {
      const { labelKey, searchWordsKey: wordsKey } =
        typeof setting === 'string' ? { labelKey: setting } : setting
      const label = t(labelKey)
      if (seen.has(label) || !matches(labelKey, wordsKey)) continue
      seen.add(label)
      results.push({ label, path, to, setting: label })
    }
  }

  for (const group of groups) {
    const groupLabel = t(`settings:${group.labelKey}`)
    for (const item of group.items) {
      const pageKey = `settings:${item.labelKey}`
      const path = `${groupLabel} › ${t(pageKey)}`
      searchPage(pageKey, path, item.to, item.settings, item.searchWordsKey)
      for (const subpage of item.subpages ?? []) {
        const subpagePath = `${path} › ${t(subpage.labelKey)}`
        searchPage(subpage.labelKey, subpagePath, subpage.to, subpage.settings)
      }
    }
  }
  return results
}
