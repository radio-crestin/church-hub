import { DASHBOARD_URL, SIGN_IN_URL } from '../../site'
import { usePage } from '../PageContext'

/**
 * Sign in, or Open dashboard for a browser that already has a church: both
 * are in the page, and the `has-church` class on <html> (set before the
 * first paint) shows one (data-when, src/styles.css).
 */
export function AccountLinks({ className }: { className: string }) {
  const { nav } = usePage().strings
  return (
    <>
      <a href={SIGN_IN_URL} className={className} data-when="signed-out">
        {nav.signIn}
      </a>
      <a href={DASHBOARD_URL} className={className} data-when="signed-in">
        {nav.openApp}
      </a>
    </>
  )
}
