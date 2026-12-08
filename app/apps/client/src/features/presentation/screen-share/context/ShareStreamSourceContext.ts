import { createContext, useContext } from 'react'

import { screenShareSocketUrl } from '../service/screenShareApi'
import {
  type OpenShareStream,
  openShareSocket,
} from '../utils/shareStreamConnection'

/** Where a screen gets the share's stream from. */
export interface ShareStreamSource {
  /** The stream of share `session`; null when there is none to open. */
  open: (session: number | string, attempt: number) => OpenShareStream | null
  /**
   * The stream itself carries JPEG frames when H.264 can't come (a sharer
   * without an encoder): no separate MJPEG stream to show.
   */
  jpegInBand: boolean
}

/** The church's own screens: the server's websocket. */
const serverSource: ShareStreamSource = {
  open: (session, attempt) => {
    const url = screenShareSocketUrl(session)
    return url ? openShareSocket(`${url}&attempt=${attempt}`) : null
  },
  jpegInBand: false,
}

export const ShareStreamSourceContext =
  createContext<ShareStreamSource>(serverSource)

export const useShareStreamSource = () => useContext(ShareStreamSourceContext)
