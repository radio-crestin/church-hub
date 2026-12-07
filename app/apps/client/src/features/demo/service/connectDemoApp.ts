import { WEB_APP_API_ORIGIN } from '~/config'
import { installTunnel, type Tunnel } from '~/features/remote-access'
import { setStoredUserToken } from '~/service/api-url'

/** The page's API calls go to the demo's server, signed in as its admin. */
export function connectDemoApp(server: {
  tunnel: Tunnel
  userToken: string
}): void {
  setStoredUserToken(server.userToken)
  installTunnel(server.tunnel, WEB_APP_API_ORIGIN)
}
