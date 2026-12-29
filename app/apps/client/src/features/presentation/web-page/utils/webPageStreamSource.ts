import { goesThroughTunnel } from '~/features/remote-access/tunnel/installTunnel'
import type { ShareStreamSource } from '../../screen-share'
import { inBandQuery } from '../../screen-share/utils/inBandQuery'
import { openShareSocket } from '../../screen-share/utils/shareStreamConnection'
import { webPageMjpegUrl, webPageStreamSocketUrl } from '../service/webPageUrls'

/** An open web page's live picture, from the church's own server. */
export function webPageStreamSource(pageId: string): ShareStreamSource {
  return {
    open: (session, attempt) => {
      const query = {
        session: String(session),
        attempt: String(attempt),
        ...inBandQuery(),
      }
      const url = webPageStreamSocketUrl(pageId, query)
      return url ? openShareSocket(url) : null
    },
    mjpegUrl: (session) => webPageMjpegUrl(pageId, String(session)),
    jpegInBand: goesThroughTunnel(),
  }
}
