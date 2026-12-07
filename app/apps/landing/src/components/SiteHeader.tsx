import { GitHubButton } from './GitHubButton'
import { LanguageSwitch } from './LanguageSwitch'
import { usePage } from './PageContext'
import { AppMark } from '../../../client/src/ui/brand/AppMark'
import { pagePath, SIGN_IN_URL } from '../site'

/** The mark, the page's sections, the language, GitHub, sign-in and Download. */
export function SiteHeader() {
  const { locale, strings } = usePage()
  const { nav } = strings
  return (
    <header className="site-header page-x">
      <div className="mx-auto flex h-16 max-w-[76rem] items-center gap-2 sm:gap-3">
        <a
          href={pagePath(locale)}
          aria-label={nav.home}
          className="focus-ring flex shrink-0 items-center gap-2 rounded-lg text-[0.9375rem] font-semibold whitespace-nowrap text-fg"
        >
          <AppMark size={28} />
          Church Hub
        </a>
        <nav aria-label={nav.label} className="ml-6 hidden lg:block">
          <ul className="flex items-center gap-1 text-sm">
            {(
              [
                ['#features', nav.features],
                ['#get-started', nav.howItWorks],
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
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <LanguageSwitch />
          <GitHubButton />
          {/* On phones the footer has it: the bar keeps Download. */}
          <a href={SIGN_IN_URL} className="nav-link focus-ring max-md:hidden">
            {nav.signIn}
          </a>
          <a
            href="#download"
            className="button-primary focus-ring h-9 px-3.5 text-sm sm:px-4"
          >
            {nav.download}
          </a>
        </div>
      </div>
    </header>
  )
}
