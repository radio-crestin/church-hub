/** What a page is written in: a whole HTML page or fragment, or a JSX component. */
export type PageKind = 'html' | 'jsx'

/** What the app pushes to a live page while it is on screen. */
export const LIVE_SOURCES = ['levels', 'state', 'changes'] as const
export type LiveSource = (typeof LIVE_SOURCES)[number]

/** A page as an agent writes it: page_show, page_render. */
export interface PageSource {
  title: string
  kind: PageKind
  source: string
  /** JSON the page reads: churchHub.data, window.DATA, a JSX page's `data` prop. */
  data: unknown
  /** html only: false leaves the page's own look (no Church Hub stylesheet). */
  kit: boolean
}

/** What failed in a page as the app showed it (newest last). */
export interface PageError {
  at: number
  version: number
  message: string
}

/**
 * A program on this computer that serves the page itself on 127.0.0.1:<port>
 * (an agent's Python script): every device opens it through Church Hub at
 * its path, whose secret is the key (localPagePath).
 */
export interface LocalPageServer {
  port: number
  /** The process listening on the port: checked on every request. */
  pid: number
  secret: string
}

export interface PageLive {
  sources: LiveSource[]
  startedAt: number
  stoppedAt?: number
  /** Served by a program on this computer instead of from its source. */
  server?: LocalPageServer
}

export interface PageAuthor {
  kind: 'agent' | 'user'
  /** The agent's display name; null for a person. */
  agent: string | null
}

export interface Page extends PageSource {
  id: string
  /** Bumped on every update: the app reloads the page when it changes. */
  version: number
  /** The last 5 failures the app saw; a new version clears them. */
  errors: PageError[]
  live: PageLive | null
  author: PageAuthor
  /** When an agent last asked the app to show it. */
  shownAt: number | null
  createdAt: number
  updatedAt: number
}

/** At most this many errors are kept per page. */
export const MAX_PAGE_ERRORS = 5

/** A page id: lowercase letters, digits and dashes. */
export const PAGE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/
