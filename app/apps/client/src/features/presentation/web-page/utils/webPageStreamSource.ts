import type { ShareStreamSource } from '../../screen-share'
import { openShareSocket } from '../../screen-share/utils/shareStreamConnection'
import { webPageMjpegUrl, webPageStreamSocketUrl } from '../service/webPageUrls'

/** An open web page's live picture, from the church's own server. */
export function webPageStreamSource(pageId: string): ShareStreamSource {
  return {
    open: (session, attempt) => {
      const url = webPageStreamSocketUrl(pageId)
      return url
        ? openShareSocket(`${url}?session=${session}&attempt=${attempt}`)
        : null
    },
    mjpegUrl: (session) => `${webPageMjpegUrl(pageId)}?session=${session}`,
    jpegInBand: false,
  }
}
