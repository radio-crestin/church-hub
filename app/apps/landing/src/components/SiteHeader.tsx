import { GitHubButton } from './GitHubButton'
import { LanguageSwitch } from './LanguageSwitch'
import { AccountLinks } from './nav/AccountLinks'
import { MenuButton } from './nav/MenuButton'
import { MobileMenu } from './nav/MobileMenu'
import { NavDropdown } from './nav/NavDropdown'
import { navGroups } from './nav/navGroups'
import { usePage } from './PageContext'
import { AppMark } from '../../../client/src/ui/brand/AppMark'
import { pagePath } from '../site'

/**
 * The bar over the page: the mark, Product and Resources dropdowns,
 * Questions, then the language, GitHub, sign-in and Download. Narrow
 * screens keep the mark and Download, the rest in a menu
 * (src/styles/navigation.css, src/client/navigation.ts).
 */
export function SiteHeader() {
  const { locale, strings } = usePage()
  const { nav } = strings
  const groups = navGroups(nav)
  return (
    <header className="site-nav page-x" data-site-nav>
      <div className="site-nav-bar">
        <a
          href={pagePath(locale)}
          aria-label={nav.home}
          className="site-nav-home focus-ring"
        >
          <AppMark size={24} />
          Church Hub
        </a>
        <nav aria-label={nav.label} className="site-nav-links">
          <ul>
            {groups.map((group) => (
              <NavDropdown key={group.id} group={group} />
            ))}
            <li>
              <a href="#questions" className="nav-link focus-ring">
                {nav.faq}
              </a>
            </li>
          </ul>
        </nav>
        <div className="site-nav-actions">
          <div className="site-nav-wide">
            <LanguageSwitch />
            <GitHubButton />
            <span className="site-nav-divider" aria-hidden="true" />
            <AccountLinks className="nav-link focus-ring" />
          </div>
          <a
            href="#download"
            className="button-primary focus-ring site-nav-download"
          >
            {nav.download}
          </a>
          <MenuButton />
        </div>
      </div>
      <MobileMenu groups={groups} />
    </header>
  )
}
