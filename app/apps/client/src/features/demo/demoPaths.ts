/**
 * The landing page's embedded app (docs/landing-demo.md): `/demo` is the
 * app, `/demo/screen` what it projects. Both run apart from the web app's
 * own church, storage and analytics.
 */
export const DEMO_PATH = '/demo'
export const DEMO_SCREEN_PATH = '/demo/screen'

const DEMO_PAGE = /^\/demo(\/|$)/

/** Whether this page is the demo or its screen. */
export function isDemoPage(pathname = window.location.pathname): boolean {
  return DEMO_PAGE.test(pathname)
}

export function isDemoScreenPage(pathname = window.location.pathname): boolean {
  return pathname.replace(/\/$/, '') === DEMO_SCREEN_PATH
}

/** A display window of the demo: its screen page, on the demo's server. */
export function demoScreenUrl(screenId: number): string {
  return `${window.location.origin}${DEMO_SCREEN_PATH}?screen=${screenId}`
}
