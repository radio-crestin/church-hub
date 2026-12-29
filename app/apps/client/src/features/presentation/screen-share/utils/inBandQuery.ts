import { goesThroughTunnel } from '~/features/remote-access/tunnel/installTunnel'
import { getStoredUserToken } from '~/service/api-url'
import { supportsShareVideo } from './supportsShareVideo'

/**
 * What a page behind the encrypted link asks of a live picture's socket: all
 * of it in that one stream, JPEG frames too (the server's inBandViewer.ts).
 * The link carries no cookie, so the sign-in goes in the address, inside it.
 */
export function inBandQuery(): Record<string, string> {
  if (!goesThroughTunnel()) return {}
  const token = getStoredUserToken()
  return {
    jpeg: '1',
    h264: supportsShareVideo() ? '1' : '0',
    ...(token && { token }),
  }
}
