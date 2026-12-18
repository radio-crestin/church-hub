import { getOBSConfig } from '../../../livestream/obs/config'
import { obsConnection } from '../../../livestream/obs/websocket-client'

/** Livestream's OBS connection as the sync tools show it: never the password, only whether one is saved. */
export async function obsConnectionInfo() {
  const { connected, host, port } = obsConnection.getConnectionStatus()
  const config = await getOBSConfig()
  return {
    connected,
    host,
    port,
    passwordSaved: config.password !== '',
    autoConnect: config.autoConnect,
  }
}
