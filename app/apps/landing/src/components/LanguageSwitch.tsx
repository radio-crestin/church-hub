import { usePage } from './PageContext'
import { LOCALES, pagePath } from '../site'

/**
 * RO | EN. The choice is remembered (src/client/language.ts) and wins over
 * the browser's languages. On narrow screens the header's is in its menu.
 */
export function LanguageSwitch() {
  const { locale, strings } = usePage()
  return (
    <nav aria-label={strings.nav.language} className="language-switch">
      {LOCALES.map((option) => (
        <a
          key={option}
          href={pagePath(option)}
          hrefLang={option}
          lang={option}
          aria-current={option === locale ? 'page' : undefined}
          data-locale={option}
          className="language-option focus-ring"
        >
          {option.toUpperCase()}
        </a>
      ))}
    </nav>
  )
}
