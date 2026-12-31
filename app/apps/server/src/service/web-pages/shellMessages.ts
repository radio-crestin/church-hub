import type { WebPageInput, WebPageSection } from './types'

/**
 * What this server and the desktop app tell each other over their link, as JSON
 * (the app's side: app/tauri/src/web_page/messages.rs).
 */

/** To the desktop app. `page` is the page's id. */
export type ShellCommand = { page: string } & (
  | {
      type: 'open'
      url: string
      /** What its pictures are sent with (GET /api/web-pages/:id/ingest, /ingest-section). */
      token: string
      /** The projector windows it may lie in, the main screen's first. */
      windows: string[]
      /** The main screen's size, while no projector window is open. */
      width: number
      height: number
      /** This computer's own addresses and names, which it may never go to. */
      ownHosts: string[]
    }
  | { type: 'close' | 'back' | 'reload' }
  | { type: 'navigate'; url: string }
  | { type: 'zoom'; percent: number }
  /** The part of it the screens show; null: all of it. */
  | { type: 'section'; section: WebPageSection | null }
  | { type: 'sound'; on: boolean }
  | { type: 'volume'; percent: number }
  | { type: 'input'; input: WebPageInput }
)

/** From the desktop app: what changed about a page. */
export interface ShellReport {
  page: string
  url?: string
  /** When it changed; a page without a title says none. */
  title?: string
  canGoBack?: boolean
  loaded?: boolean
  /** It was sent somewhere that doesn't load, and stays where it was. */
  notLoaded?: boolean
  /** Its web view is gone (it crashed, or its window closed). */
  gone?: boolean
}
