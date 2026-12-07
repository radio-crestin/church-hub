/**
 * Where the app's routes live in the address bar: the build's base
 * (`/`, or a preview's path), or, in the web app running a named church,
 * under its address (`/<slug>`, so `/<slug>/songs/12`). Set by the web
 * app's start before the router loads; everything that builds an app
 * address (display windows, page windows) reads it here.
 */
let basepath = import.meta.env.BASE_URL.replace(/(.)\/$/, '$1')

export const appBasepath = () => basepath

export function setAppBasepath(path: string) {
  basepath = path.replace(/(.)\/$/, '$1')
}

/** The app's address of a route (`/songs/12` → `/<slug>/songs/12`). */
export const appPath = (route: string) =>
  `${basepath === '/' ? '' : basepath}${route}`

/** The route an address of the app is at (`/<slug>/screen/2` → `/screen/2`). */
export function appRouteOf(pathname: string): string {
  if (basepath === '/' || !pathname.startsWith(basepath)) return pathname
  return pathname.slice(basepath.length) || '/'
}
