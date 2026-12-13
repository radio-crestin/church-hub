import { DEMO_PATH } from '~/features/demo/demoPaths'
import { shownTheme } from '../utils/shownTheme'

/**
 * Opens the demo church in the phone app, in its language and theme. On
 * `/demo` the page keeps its storage in memory (index.html), so the demo
 * never reads or writes what the phone keeps, and starts afresh each time.
 */
export function enterPhoneDemo(language: string): void {
  const options = new URLSearchParams({ lang: language, theme: shownTheme() })
  window.location.assign(`${DEMO_PATH}?${options}`)
}
