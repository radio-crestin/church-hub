import { DASHBOARD_URL, SIGN_IN_URL } from '../../site'
import { usePage } from '../PageContext'

/**
 * The header's account button: Sign in, or Open the app (blue: that
 * visitor's main action) for a browser that already has a church. Both are
 * in the page, and the `has-church` class on <html> (set before the first
 * paint, src/pages/churchScript.ts) shows one (data-when, src/styles.css):
 * no flash, no shift. The web app opens on the browser's church from
 * DASHBOARD_URL itself (placeApp).
 */
export function AccountLinks() {
  const { nav } = usePage().strings
  return (
    <>
      <a
        href={SIGN_IN_URL}
        className="button-secondary focus-ring site-nav-account"
        data-when="signed-out"
      >
        {nav.signIn}
      </a>
      <a
        href={DASHBOARD_URL}
        className="button-primary focus-ring site-nav-account"
        data-when="signed-in"
      >
        {nav.openApp}
      </a>
    </>
  )
}
