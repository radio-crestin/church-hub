import { HUB_BACKEND_URL } from '~/features/public-app/service/currentBackendUrl'
import {
  parseWatchUrl,
  type WatchTarget,
} from '~/features/shared-screens/viewer/parseWatchUrl'
import { churchHubBackendUrl } from './churchHubBackendUrl'

/**
 * The shared screen a `/watch#c=…` address opens in the phone app, through
 * a relay of Church Hub's own: one the link names elsewhere gives way to
 * the hub's (the same backend, for its older hosts).
 */
export function trustedWatchTarget(url: URL): WatchTarget | 'invalid' {
  const target = parseWatchUrl(url) ?? 'invalid'
  if (target === 'invalid') return target
  return {
    ...target,
    relay: churchHubBackendUrl(target.relay) ?? HUB_BACKEND_URL,
  }
}
