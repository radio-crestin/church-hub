import { createContext, useContext } from 'react'

import { webPageStreamSource } from '../../web-page/utils/webPageStreamSource'
import {
  screenShareSocketUrl,
  screenShareStreamUrl,
} from '../service/screenShareApi'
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
  ofWebPage?: (pageId: string) => ShareStreamSource
}

/** The church's own screens: the server's websocket. */
const serverSource: ShareStreamSource = {
  open: (session, attempt) => {
    const url = screenShareSocketUrl(session)
    return url ? openShareSocket(`${url}&attempt=${attempt}`) : null
  },
  mjpegUrl: screenShareStreamUrl,
  jpegInBand: false,
  ofWebPage: webPageStreamSource,
}

export const ShareStreamSourceContext =
  createContext<ShareStreamSource>(serverSource)

export const useShareStreamSource = () => useContext(ShareStreamSourceContext)
