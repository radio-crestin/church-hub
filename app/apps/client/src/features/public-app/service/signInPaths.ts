const BASE = import.meta.env.BASE_URL

/**
 * Where the web sign-in comes back from Google or Apple (finishSignIn):
 * never a page.
 * The backend gives a super admin's ticket only to a return path ending in
 * `/login` (churchhub-backend/src/sync/owner/adminTicket.ts), so the path
 * stays; old links to it still land in the app.
 */
export const SIGN_IN_RETURN_PATH = `${BASE}login`

/** The account page: signing in, then deleting the account (the stores' account-deletion link). */
export const ACCOUNT_PATH = `${BASE}account`

/**
 * The query that signs in (straight to the backend's only provider when
 * signed out, else its church menu offers them) and opens the app's church
 * menu: `?signin`, or `?signin=add` on joining or
 * starting a church.
 */
export const SIGN_IN_PARAM = 'signin'

/** The web app at `root`, signing in, then its church menu open (`add`: on joining or starting a church). */
export const signInUrlOf = (root: string, add = false) =>
  `${root.replace(/\/+$/, '')}/present?${SIGN_IN_PARAM}${add ? '=add' : ''}`
