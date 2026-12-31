import { goesThroughTunnel } from '~/features/remote-access/tunnel/installTunnel'
import type { ShareStreamSource } from '../../screen-share'
import { inBandQuery } from '../../screen-share/utils/inBandQuery'
import { openShareSocket } from '../../screen-share/utils/shareStreamConnection'
import { webPageMjpegUrl, webPageStreamSocketUrl } from '../service/webPageUrls'

/**
 * An open web page's live picture, from the church's own server: all of it for
 * who works it (`isWhole`), what the screens show of it for a screen.
 */
export function webPageStreamSource(
  pageId: string,
  isWhole = false,
): ShareStreamSource {
  const as: Record<string, string> = isWhole ? {} : { as: 'screen' }
  return {
    open: (session, attempt) => {
      const query = {
        session: String(session),
        attempt: String(attempt),
        ...as,
        ...inBandQuery(),
      }
      const url = webPageStreamSocketUrl(pageId, query)
      return url ? openShareSocket(url) : null
    },
    mjpegUrl: (session) =>
      webPageMjpegUrl(pageId, { session: String(session), ...as }),
    jpegInBand: goesThroughTunnel(),
  }
}
