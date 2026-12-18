import { getListenHost } from '../../../../utils/listenHost'
import { getServerPort } from '../../../../utils/serverPort'
import { getExternalInterfaces } from '../../../network/getExternalInterfaces'

/** The flash page's path on Church Hub's own server, and its addresses for phones on the network. */
export function signalPageUrls(token: string): {
  path: string
  network: string[]
} {
  const path = `/obs-sync/${token}/`
  const onNetwork = getListenHost() === '0.0.0.0'
  return {
    path,
    network: onNetwork
      ? getExternalInterfaces().map(
          (i) => `http://${i.address}:${getServerPort()}${path}`,
        )
      : [],
  }
}
