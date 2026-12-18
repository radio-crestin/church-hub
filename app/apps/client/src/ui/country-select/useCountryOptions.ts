import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { COUNTRY_CODES } from './countryCodes'
import type { SelectOption } from '../select'

/**
 * Every country as a Select option, named in the app's language with its
 * code as the hint: the `pinned` ones first, in their order, then the rest
 * by name.
 */
export function useCountryOptions(
  pinned: readonly string[] = [],
): SelectOption[] {
  const { i18n } = useTranslation()
  const language = i18n.language
  const pinnedKey = pinned.join(',')
  return useMemo(() => {
    const names = new Intl.DisplayNames([language, 'en'], { type: 'region' })
    const option = (code: string) => ({
      value: code,
      label: names.of(code) ?? code,
      hint: code,
    })
    const first = pinnedKey ? pinnedKey.split(',') : []
    const rest = COUNTRY_CODES.filter((code) => !first.includes(code))
      .map(option)
      .sort((a, b) => a.label.localeCompare(b.label, language))
    return [...first.map(option), ...rest]
  }, [language, pinnedKey])
}
