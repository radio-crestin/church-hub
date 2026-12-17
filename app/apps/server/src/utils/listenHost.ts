import { isLanAccessOn } from '../service/lan-access/lanAccessState'

/**
 * The address the server listens on: this machine only until devices on the
 * church network may reach it (service/lan-access), then every interface, so
 * phones and other computers there do. Listening on the network is what
 * raises Windows' firewall dialog, so it waits for the first invitation link
 * (T-286). The e2e suite sets CHURCH_HUB_LISTEN_HOST=127.0.0.1: a test server
 * never opens a LAN port, and stands in for one on loopback (T-193).
 */
export function getListenHost(): string {
  return (
    process.env.CHURCH_HUB_LISTEN_HOST ||
    (isLanAccessOn() ? '0.0.0.0' : '127.0.0.1')
  )
}
