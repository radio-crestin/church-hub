import { AccountLinks } from './AccountLinks'
import { NavEntryLink } from './NavEntryLink'
import type { NavGroup } from './navGroups'
import { LanguageSwitch } from '../LanguageSwitch'
import { usePage } from '../PageContext'

export const MOBILE_MENU_ID = 'site-menu'

/**
 * The header's menu on narrow screens: a sheet under the bar with both
 * groups, the language, sign-in and Download (src/client/navigation.ts).
 */
export function MobileMenu({ groups }: { groups: NavGroup[] }) {
  const { nav } = usePage().strings
  return (
    <div id={MOBILE_MENU_ID} className="site-menu" data-site-menu>
      <nav aria-label={nav.label} className="site-menu-groups">
        {groups.map((group) => (
          <div key={group.id} className="site-menu-group">
            <p id={`site-menu-${group.id}`} className="site-menu-title">
              {group.label}
            </p>
            <ul aria-labelledby={`site-menu-${group.id}`}>
              {group.entries.map((entry) => (
                <li key={entry.href}>
                  <NavEntryLink entry={entry} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="site-menu-actions">
        <LanguageSwitch />
        <AccountLinks className="button-secondary focus-ring h-11 w-full text-[0.9375rem]" />
        <a
          href="#download"
          className="button-primary focus-ring h-11 w-full text-[0.9375rem]"
        >
          {nav.download}
        </a>
      </div>
    </div>
  )
}
