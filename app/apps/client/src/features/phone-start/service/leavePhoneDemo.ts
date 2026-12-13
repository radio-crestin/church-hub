import { demoIndexOf } from '../utils/demoIndex'

/**
 * Back to the phone's first screen, the entry before the demo's first page
 * (keepDemoInPageHistory), so the phone's Back on it leaves the app, as on
 * any first screen. Nothing of the demo is kept. With no such entry, the
 * first screen replaces the demo.
 */
export function leavePhoneDemo(): void {
  const steps = (demoIndexOf(window.history.state) ?? 0) + 1
  if (window.history.length > steps) window.history.go(-steps)
  else window.location.replace(import.meta.env.BASE_URL)
}
