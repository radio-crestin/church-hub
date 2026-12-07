import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { COUNTRY_CODES } from '../service/countryCodes'

/** Every country as a select option, named in the app's language, sorted. */
export function useCountryOptions() {
  const { i18n } = useTranslation()
  const language = i18n.language
  return useMemo(() => {
    const names = new Intl.DisplayNames([language, 'en'], { type: 'region' })
    return COUNTRY_CODES.map((code) => ({
      value: code as string,
      label: names.of(code) ?? code,
    })).sort((a, b) => a.label.localeCompare(b.label, language))
  }, [language])
}
