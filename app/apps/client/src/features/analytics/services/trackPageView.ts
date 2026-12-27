import { trackEvent } from './trackEvent'
import { getCurrentFeature, markRouteKnown } from '../utils/currentRoute'

/**
 * A page resolved: send a `$pageview` when the path changed (not when only its search, like a song search, did).
 */
export function trackPageView(pathChanged: boolean): void {
  markRouteKnown()
  if (pathChanged) trackEvent('$pageview', { feature: getCurrentFeature() })
}
