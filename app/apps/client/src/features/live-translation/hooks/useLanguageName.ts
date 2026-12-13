import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Names a language in the app's language, capitalized as a label starts:
 * "uk" → "Ucraineană" in Romanian, "Ukrainian" in English.
 */
export function useLanguageName(): (code: string) => string {
  const { i18n } = useTranslation()
  const language = i18n.language
  return useMemo(() => {
    const names = new Intl.DisplayNames([language, 'en'], { type: 'language' })
    return (code: string) => {
      const name = names.of(code) ?? code
      return name.charAt(0).toLocaleUpperCase(language) + name.slice(1)
    }
  }, [language])
}
