import { GitHubButton } from './GitHubButton'
import { LanguageSwitch } from './LanguageSwitch'
import { usePage } from './PageContext'
import { AppMark } from '../../../client/src/ui/brand/AppMark'
import {
  GITHUB_URL,
  ISSUES_URL,
  PRIVACY_URL,
  RELEASES_URL,
  SIGN_IN_URL,
} from '../site'

function LinkColumn({
  title,
  links,
}: {
  title: string
  links: readonly (readonly [string, string])[]
}) {
  return (
    <div>
      <h2 className="text-sm font-medium text-fg">{title}</h2>
      <ul className="mt-4 space-y-3 text-sm">
        {links.map(([href, label]) => (
          <li key={href}>
            <a href={href} className="text-link-quiet focus-ring">
              {label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The mark and its promise, the page's links, GitHub and the language. */
export function SiteFooter() {
  const { strings } = usePage()
  const { footer, nav } = strings
  return (
    <footer className="page-x border-t border-line bg-panel">
      <div className="mx-auto grid max-w-[76rem] grid-cols-1 gap-10 py-14 sm:grid-cols-2 lg:grid-cols-12">
        <div className="sm:col-span-2 lg:col-span-5">
          <p className="flex items-center gap-2 text-[0.9375rem] font-semibold text-fg">
            <AppMark size={28} />
            Church Hub
          </p>
          <p className="mt-4 max-w-[22rem] text-sm leading-relaxed text-fg-label">
            {footer.tagline}
          </p>
          <div className="mt-6">
            <GitHubButton size="large" />
          </div>
        </div>
        <div className="lg:col-span-2">
          <LinkColumn
            title={footer.product}
            links={[
              ['#features', nav.features],
              ['#get-started', nav.howItWorks],
              ['#questions', nav.faq],
              ['#download', nav.download],
              [SIGN_IN_URL, nav.signIn],
            ]}
          />
        </div>
        <div className="lg:col-span-3">
          <LinkColumn
            title={footer.resources}
            links={[
              [GITHUB_URL, footer.github],
              [RELEASES_URL, footer.releases],
              [ISSUES_URL, footer.issues],
              [PRIVACY_URL, footer.privacy],
            ]}
          />
        </div>
        <div className="lg:col-span-2">
          <h2 className="text-sm font-medium text-fg">{footer.language}</h2>
          <div className="mt-4">
            <LanguageSwitch />
          </div>
        </div>
      </div>
    </footer>
  )
}
