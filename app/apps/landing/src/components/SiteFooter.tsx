import { usePage } from './PageContext'
import { AppMark } from '../../../client/src/ui/brand/AppMark'
import {
  CONTACT_URL,
  GITHUB_URL,
  PRIVACY_URL,
  pagePath,
  RELEASES_URL,
} from '../site'

/** GitHub, releases, privacy, contact and the other language. */
export function SiteFooter() {
  const { locale, strings } = usePage()
  const { footer, nav } = strings
  const otherLocale = locale === 'ro' ? 'en' : 'ro'
  const links = [
    [GITHUB_URL, footer.github],
    [RELEASES_URL, footer.releases],
    [PRIVACY_URL, footer.privacy],
    [CONTACT_URL, footer.contact],
  ] as const
  return (
    <footer className="page-x border-t border-line bg-panel">
      <div className="mx-auto flex max-w-[75rem] flex-col gap-6 py-10 md:flex-row md:items-center md:justify-between">
        <p className="flex items-center gap-2 text-sm text-fg-label">
          <AppMark size={20} />
          {footer.tagline}
        </p>
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {links.map(([href, label]) => (
            <li key={href}>
              <a href={href} className="text-link-quiet focus-ring">
                {label}
              </a>
            </li>
          ))}
          <li>
            <a
              href={pagePath(otherLocale)}
              hrefLang={otherLocale}
              lang={otherLocale}
              className="text-link-quiet focus-ring"
            >
              {nav.switchLanguage}
            </a>
          </li>
        </ul>
      </div>
    </footer>
  )
}
