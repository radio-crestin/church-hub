/**
 * The hub's paths the store app never opens (docs/backend-endpoint.md,
 * "One host"): the landing page's, the backend's and the bucket's, the
 * landing's demo and Google's sign-in return; and the web app's pages the
 * app has none of: invites (it joins by the computer's code), a church's
 * shared songs (`/<slug>/s/<id>`) and the super admin's panel. Every other
 * path is a page of the web app, which the app opens instead. Written as
 * Apple's apple-app-site-association reads them: `*` is any run of
 * characters, `/` included. Exact words, not prefixes (`/en`, `/en/*`,
 * not `/en*`), so a church's address such as `/english-church` still
 * opens in the app.
 */
export const NOT_APP_PATHS = [
  '/',
  '/en',
  '/en/*',
  '/landing/*',
  '/og/*',
  '/robots.txt',
  '/sitemap.xml',
  '/api/*',
  '/cdn/*',
  '/demo',
  '/demo/*',
  '/login',
  '/login/*',
  '/join',
  '/join/*',
  '/*/join',
  '/*/s/*',
  '/admin',
  '/admin/*',
]

const escapeRegExp = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const patternRegExp = (pattern: string) =>
  new RegExp(`^${pattern.split('*').map(escapeRegExp).join('.*')}$`)

const NOT_APP_PATH_REGEXPS = NOT_APP_PATHS.map(patternRegExp)

/** Whether the store app opens this path of the hub. */
export function isAppLinkPath(pathname: string): boolean {
  return !NOT_APP_PATH_REGEXPS.some((regExp) => regExp.test(pathname))
}
