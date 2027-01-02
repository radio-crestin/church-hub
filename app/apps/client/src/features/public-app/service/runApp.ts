import { WEB_APP_API_ORIGIN } from '~/config'
import {
  installTunnel,
  isTunnelInUse,
  type Tunnel,
} from '~/features/remote-access'
import { holdAppStart, releaseAppStart } from '~/features/startup/appStartGate'
import { setStoredUserToken } from '~/service/api-url'
import { markStep } from '../utils/markStep'

/**
 * The app's code (the router and its first page), downloading while the
 * start still finds its server; it mounts once runApp lets it.
 */
export function loadApp(): Promise<typeof import('~/router')> {
  holdAppStart()
  markStep('app-requested')
  const app = import('~/router')
  // Awaited in runApp, which reports a failure; until then it isn't unhandled.
  app.catch(() => {})
  return app
}

/** A server gone (the PC turned off): the next start finds the way again. */
export function startOverOnClose(tunnel: Tunnel): void {
  installTunnel(tunnel, WEB_APP_API_ORIGIN)
  tunnel.onClose(() => {
    if (isTunnelInUse(tunnel)) window.location.reload()
  })
}

/** The app goes on, on its server, and mounts once it is loaded. */
export async function showLoadedApp(app: Promise<unknown>): Promise<void> {
  releaseAppStart()
  await app
  markStep('app-loaded')
}

/** The full app, on the server the tunnel reaches (the router mounts it). */
export async function runApp(
  app: Promise<unknown>,
  tunnel: Tunnel,
  userToken?: string,
  useTunnel: (tunnel: Tunnel) => void = startOverOnClose,
): Promise<void> {
  if (userToken) setStoredUserToken(userToken)
  useTunnel(tunnel)
  await showLoadedApp(app)
}
