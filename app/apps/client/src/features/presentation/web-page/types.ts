import type {
  WebPage,
  WebPageConfig,
} from '../../../../../server/src/service/web-pages/types'

export type {
  WebPageConfig,
  WebPageError,
  WebPageInput,
  WebPageKey,
  WebPageSection,
} from '../../../../../server/src/service/web-pages/types'

/** An open page, as GET /api/web-pages lists it. */
export interface OpenWebPage extends WebPage {
  /** Asked for while it loads: it goes on the screens once it is ready. */
  isWaiting: boolean
}

/** The page the control room's preview is for. */
export interface WorkedWebPage extends OpenWebPage {
  isOnScreens: boolean
  /** Just opened to be shown: the preview asks whether now or set up first. */
  isUndecided: boolean
}

export interface WebPages {
  /** The desktop app runs on the church's computer: it holds the pages. */
  isAvailable: boolean
  pages: OpenWebPage[]
  used: WebPageConfig[]
}
