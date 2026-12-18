import { getServerPort } from '../../../../utils/serverPort'
import { getExternalInterfaces } from '../../../network/getExternalInterfaces'

/** The page's path on this computer. */
export const signalPagePath = (id: string) => `/signal/${id}`

/**
 * The addresses a phone on the church network opens the page at: this
 * computer's network addresses on Church Hub's own port, the same ones
 * Settings › Phones pairs with. Empty when it has no network.
 */
export function signalPageUrls(id: string): string[] {
  const port = getServerPort()
  return getExternalInterfaces().map(
    ({ address }) => `http://${address}:${port}${signalPagePath(id)}`,
  )
}
