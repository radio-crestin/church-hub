import { openNextWebPage } from './openNextWebPage'
import {
  askForWaitingPages,
  askPresentedPage,
  closeAllWebPages,
  closeScreensOf,
  closeWebPage,
  findOpenWebPage,
  forgetPictures,
  onWebPageSettled,
  openWebPage,
  setWebPageMuted,
  setWebPageVolume,
  takeShellReport,
} from './openWebPages'
import { followShell, isShellLinked, toShell } from './shellLink'
import { stepOfWebPage } from './stepOfWebPage'
import type { WebPage, WebPageConfig, WebPageStep } from './types'
import { rememberWebPage } from './usedWebPages'
import { createLogger } from '../../utils/logger'
import {
  broadcastPresentationState,
  broadcastWebPagesChanged,
  onPresentationStateBroadcast,
} from '../../websocket'
import {
  clearTemporaryContent,
  getPresentationState,
  updatePresentationState,
} from '../presentation/presentation-state'
import type { PresentationState } from '../presentation/types'
import { endScreenShareSession } from '../screen-share/session'

const logger = createLogger('web-pages')

/**
 * A page asked for while it still loads: it goes on the screens once it is
 * ready, unless something else went on them, or came off them, in between.
 */
let waiting: { page: string; step: WebPageStep; since: number } | null = null
/** Everyone who presents sees which page is on its way. */
function waitFor(next: typeof waiting) {
  if (next === waiting) return
  waiting = next
  broadcastWebPagesChanged()
}

/** The page on the screens, as the last state said. */
let shown: string | null = null

/** The page a state presents, hidden or not. */
function presentedPage(state = getPresentationState()): string | null {
  const content = state.temporaryContent
  return content?.type === 'web_page' ? content.data.pageId : null
}

/** The page a state puts on the screens, if any. */
function pageOnScreens(state: PresentationState): string | null {
  return state.isPresenting && !state.isHidden ? presentedPage(state) : null
}

/** Whether the screens show this page now. */
export const isWebPageOnScreens = (id: string): boolean =>
  pageOnScreens(getPresentationState()) === id

function present(page: WebPage, step: WebPageStep): PresentationState {
  waitFor(null)
  endScreenShareSession()
  const given = findOpenWebPage(page.id)?.names.given
  if (given) rememberWebPage(given)
  logger.info(`Web page ${page.id} goes on the screens`)
  return updatePresentationState({
    temporaryContent: {
      type: 'web_page',
      data: {
        pageId: page.id,
        title: page.title,
        startedAt: Date.now(),
        ...step,
      },
    },
    currentSongSlideId: null,
    isHidden: false,
    isPresenting: true,
  })
}

/**
 * Puts an open page on the screens: at once when it is ready, else as soon as
 * it is; until then they keep what they show. Returns what they show now.
 */
export function showWebPage(
  id: string,
  step: WebPageStep = stepOfWebPage(id),
): PresentationState {
  const page = findOpenWebPage(id)?.page
  if (page?.status === 'ready') return present(page, step)
  const state = getPresentationState()
  if (page?.status === 'loading') {
    waitFor({ page: id, step, since: state.updatedAt })
  }
  return state
}

/** A presentation reached its web page: opened now, unless it already is. */
export function showWebPageItem(
  itemId: number,
  config: WebPageConfig,
  step: Required<WebPageStep>,
): PresentationState {
  const page = openWebPage(config, { itemId, scheduleId: step.scheduleId })
  return showWebPage(page.id, step)
}

export const isWaitingToShow = (id: string) => waiting?.page === id

/** Takes the page off the screens, if it is what they show, and closes it. */
export function takeOffAndClose(id: string) {
  if (presentedPage() === id) {
    broadcastPresentationState(clearTemporaryContent())
  }
  closeWebPage(id)
}

/** Sound comes only from the page on the screens. */
function setSound(id: string) {
  const entry = findOpenWebPage(id)
  if (!entry) return
  toShell({ type: 'sound', page: id, on: shown === id && !entry.page.muted })
}

export function muteWebPage(id: string, muted: boolean) {
  setWebPageMuted(id, muted)
  setSound(id)
}

export function turnWebPageVolume(id: string, percent: number) {
  setWebPageVolume(id, percent)
  setSound(id)
}

function followScreens(state: PresentationState) {
  if (waiting && state.updatedAt !== waiting.since) waitFor(null)
  if (isShellLinked()) openNextWebPage(state)
  const now = pageOnScreens(state)
  if (now === shown) return
  const before = shown
  shown = now
  if (before) {
    setSound(before)
    // Off the screens it is the operator's alone again.
    const page = findOpenWebPage(before)
    if (page) closeScreensOf(page)
  }
  if (!now) return
  // The last picture may be of the operator signing in on it.
  const page = findOpenWebPage(now)
  if (page) forgetPictures(page)
  setSound(now)
}

/** Starts following the screens and the desktop app; once, as the server starts. */
export function startWebPages() {
  askPresentedPage(() => presentedPage())
  onPresentationStateBroadcast(followScreens)
  onWebPageSettled((page) => {
    if (page.status === 'failed' && presentedPage() === page.id) {
      broadcastPresentationState(clearTemporaryContent())
    }
    if (waiting?.page !== page.id) return
    const { step } = waiting
    waitFor(null)
    if (page.status !== 'ready') return
    broadcastPresentationState(present(page, step))
  })
  followShell({
    onLinked: askForWaitingPages,
    onReport: takeShellReport,
    onGone: () => {
      if (presentedPage()) {
        broadcastPresentationState(clearTemporaryContent())
      }
      closeAllWebPages()
    },
  })
}
