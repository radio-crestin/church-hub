import type {
  WebPage,
  WebPageConfig,
  WebPageError,
} from '../../../../../server/src/service/web-pages/types'

export type {
  WebPageConfig,
  WebPageError,
  WebPageInput,
  WebPageKey,
} from '../../../../../server/src/service/web-pages/types'

/** An open page, as GET /api/web-pages lists it. */
export interface OpenWebPage extends WebPage {
  isOnScreens: boolean
  /** Asked for while it loads: it goes on the screens once it is ready. */
  isWaiting: boolean
}

export interface WebPages {
  /** The desktop app runs on the church's computer: it holds the pages. */
  isAvailable: boolean
  pages: OpenWebPage[]
  used: WebPageConfig[]
}

/** Why a page didn't open: the server's word for it. */
export type WebPageRefusal = WebPageError | 'no_app'
