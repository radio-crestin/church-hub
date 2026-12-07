import { GitHubMark } from './GitHubMark'
import { usePage } from './PageContext'
import { AppMark } from '../../../client/src/ui/brand/AppMark'
import { GITHUB_URL, pagePath, SIGN_IN_URL } from '../site'

/** The mark, the page's sections, the other language, GitHub and sign-in. */
export function SiteHeader() {
  const { locale, strings } = usePage()
  const { nav } = strings
  const otherLocale = locale === 'ro' ? 'en' : 'ro'
  return (
    <header className="page-x">
      <div className="mx-auto flex h-16 max-w-[75rem] items-center gap-3 md:gap-6">
        <a
          href={pagePath(locale)}
          aria-label={nav.home}
          className="focus-ring flex items-center gap-2 rounded-lg text-sm font-semibold whitespace-nowrap text-fg"
        >
          <AppMark size={24} />
          Church Hub
        </a>
        <nav aria-label={nav.label} className="hidden md:block">
          <ul className="flex items-center gap-1 text-sm">
            {(
              [
                ['#features', nav.features],
                ['#get-started', nav.howItWorks],
                ['#download', nav.download],
                ['#questions', nav.faq],
              ] as const
            ).map(([href, label]) => (
              <li key={href}>
                <a href={href} className="nav-link focus-ring">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-0.5 text-sm sm:gap-1">
          <a
            href={pagePath(otherLocale)}
            hrefLang={otherLocale}
            lang={otherLocale}
            aria-label={nav.switchLanguageLabel}
            className="nav-link focus-ring"
          >
            {nav.switchLanguage}
          </a>
          <a
            href={GITHUB_URL}
            aria-label={nav.github}
            className="nav-link focus-ring flex items-center gap-1.5"
          >
            <GitHubMark />
            <span className="hidden sm:inline">{nav.github}</span>
          </a>
          <a
            href={SIGN_IN_URL}
            className="button-secondary focus-ring ml-1 sm:ml-2"
          >
            {nav.signIn}
          </a>
        </div>
      </div>
    </header>
  )
}
