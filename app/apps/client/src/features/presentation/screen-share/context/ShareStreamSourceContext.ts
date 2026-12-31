import { createContext, useContext } from 'react'

import { goesThroughTunnel } from '~/features/remote-access/tunnel/installTunnel'
import { webPageStreamSource } from '../../web-page/utils/webPageStreamSource'
import {
  screenShareSocketUrl,
  screenShareStreamUrl,
} from '../service/screenShareApi'
import { inBandQuery } from '../utils/inBandQuery'
import {
  type OpenShareStream,
  openShareSocket,
} from '../utils/shareStreamConnection'

/** Where a screen gets the share's stream from. */
export interface ShareStreamSource {
  /** The stream of share `session`; null when there is none to open. */
  open: (session: number | string, attempt: number) => OpenShareStream | null
  /** The MJPEG stream of share `session`, for an <img>. */
  mjpegUrl: (session: number | string) => string
  /**
   * The stream itself carries JPEG frames when H.264 can't come (a sharer
   * without an encoder): no separate MJPEG stream to show.
   */
  jpegInBand: boolean
  /** Where a web page's picture comes from; the same place when it is not said. */
  ofWebPage?: (pageId: string, isWhole?: boolean) => ShareStreamSource
}

/** The church's own screens: the server's websocket. */
const serverSource: ShareStreamSource = {
  open: (session, attempt) => {
    const url = screenShareSocketUrl({
      session: String(session),
      attempt: String(attempt),
      ...inBandQuery(),
    })
    return url ? openShareSocket(url) : null
  },
  mjpegUrl: screenShareStreamUrl,
  // An <img> of the MJPEG stream would go outside the encrypted link.
  get jpegInBand() {
    return goesThroughTunnel()
  },
  ofWebPage: webPageStreamSource,
}

export const ShareStreamSourceContext =
  createContext<ShareStreamSource>(serverSource)

export const useShareStreamSource = () => useContext(ShareStreamSourceContext)
