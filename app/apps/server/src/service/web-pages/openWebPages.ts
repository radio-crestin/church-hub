import { canReachSite } from './canReachSite'
import { isOwnHost, ownHosts } from './isOwnHost'
import { leadsHere } from './leadsHere'
import {
  callAnew,
  followNames,
  namesOf,
  type PageNames,
  titleOf,
} from './pageNames'
import { LARGEST_ZOOM, sectionAtLeast } from './sectionAtLeast'
import { toShell } from './shellLink'
import type { ShellReport } from './shellMessages'
import type {
  WebPage,
  WebPageConfig,
  WebPageError,
  WebPageSection,
} from './types'
import { createLogger } from '../../utils/logger'
import { broadcastWebPagesChanged } from '../../websocket'
import { getActiveScreens } from '../presentation/screens'
import { createMjpegStream } from '../screen-share/createMjpegStream'
import { createStreamRelay } from '../screen-share/createStreamRelay'

const logger = createLogger('web-pages')

/** Each takes a browser tab's memory: one on the screens, the next ones ready. */
const MOST_OPEN = 3
const LOADS_WITHIN_MS = 20_000
/** The desktop app links a moment after it has started this server. */
const LINKS_WITHIN_MS = 5_000
export const MIN_ZOOM = 30
export const MAX_ZOOM = 300

/** A page the desktop app holds, with the streams of its pictures. */
export interface OpenWebPage {
  page: WebPage
  /** The address it was opened with: its item's, whatever was followed since. */
  openedWith: string
  /** What the desktop app sends its pictures with. */
  token: string
  /** The whole page's. */
  stream: PageStream
  /** Its section's alone. */
  sectionStream: PageStream
  /** Its section as it was chosen (`fillingSection`). */
  chosenSection: WebPageSection | null
  usedAt: number
  /** The desktop app was asked for it: there may be none yet, or none at all. */
  asked: boolean
  siteAnswers: boolean
  loaded: boolean
  /** How often it was sent somewhere: the last time stands. */
  moves: number
  names: PageNames
  timer: ReturnType<typeof setTimeout>
}

type PageStream = ReturnType<typeof createPageStream>

function createPageStream() {
  const mjpeg = createMjpegStream()
  return { ...mjpeg, ...createStreamRelay(mjpeg) }
}

/**
 * What every screen but the preview gets: once a section is chosen, the
 * desktop app's picture of that alone, so nothing beside it is ever sent there.
 */
export const streamForScreens = (entry: OpenWebPage) =>
  entry.page.section ? entry.sectionStream : entry.stream

function closeStreams({ stream, sectionStream }: OpenWebPage) {
  for (const each of [stream, sectionStream]) {
    each.closeRelay()
    each.closeMjpegStreams()
  }
}

/** The page is off the screens: only who works it goes on watching. */
export function closeScreensOf({ stream, sectionStream }: OpenWebPage) {
  for (const each of [stream, sectionStream]) {
    each.closeGuests()
    each.closeMjpegGuests()
  }
}

/** Its last pictures may be of what only the operator was to see. */
export function forgetPictures({ stream, sectionStream }: OpenWebPage) {
  stream.forgetFrame()
  sectionStream.forgetFrame()
}

const open = new Map<string, OpenWebPage>()
let presentedPage: () => string | null = () => null
let settled: (page: WebPage) => void = () => {}

/** The page presented now, hidden or not: never the one closed to make room. */
export function askPresentedPage(ask: () => string | null) {
  presentedPage = ask
}

/** Each page as it becomes ready to show, or can't be shown (any more). */
export function onWebPageSettled(listener: (page: WebPage) => void) {
  settled = listener
}

export const findOpenWebPage = (id: string) => open.get(id) ?? null
export const listWebPages = () => [...open.values()].map(({ page }) => page)

function update(entry: OpenWebPage, change: Partial<WebPage>) {
  const before = entry.page.status
  entry.page = { ...entry.page, ...change }
  if (entry.page.status !== before) {
    clearTimeout(entry.timer)
    settled(entry.page)
  }
  broadcastWebPagesChanged()
}

function fail(entry: OpenWebPage, error: WebPageError) {
  if (open.get(entry.page.id) !== entry) return
  logger.warning(`Web page ${entry.page.id} can't be shown: ${error}`)
  toShell({ type: 'close', page: entry.page.id })
  closeStreams(entry)
  update(entry, { status: 'failed', error })
}

function readyWhenLoaded(entry: OpenWebPage) {
  if (entry.page.status !== 'loading') return
  if (entry.siteAnswers && entry.loaded) update(entry, { status: 'ready' })
}

/** The quick page goes last: nothing else has its address to open it again. */
function makeRoom() {
  const spare = [...open.values()]
    .filter(({ page }) => page.id !== presentedPage())
    .sort(
      (a, b) =>
        Number(a.page.isQuick) - Number(b.page.isQuick) || a.usedAt - b.usedAt,
    )
  while (open.size >= MOST_OPEN && spare.length > 0) {
    closeWebPage((spare.shift() as OpenWebPage).page.id)
  }
}

/** The projector windows by screen (openDisplayWindow.ts), the main one's first. */
function projectorWindows() {
  const screens = getActiveScreens()
  const first = screens.find(({ type }) => type === 'primary') ?? screens[0]
  const rest = screens.filter((screen) => screen !== first)
  return {
    windows: [...(first ? [first] : []), ...rest].map(
      ({ id }) => `display-${id}`,
    ),
    width: first?.width ?? 1920,
    height: first?.height ?? 1080,
  }
}

function askForPage(entry: OpenWebPage) {
  const { page, token } = entry
  entry.asked = toShell({
    type: 'open',
    page: page.id,
    url: page.url,
    token,
    ownHosts: ownHosts(),
    ...projectorWindows(),
  })
}

/** The desktop app linked: it opens what was asked for before it did. */
export function askForWaitingPages() {
  for (const entry of open.values()) {
    if (!entry.asked && entry.page.status === 'loading') askForPage(entry)
  }
}

/** A presentation's item, as a page is opened from it. */
export interface WebPageItem {
  itemId: number
  /** The presentation it runs in: another one may hold the item's own. */
  scheduleId: number
}

/** Opens a page for the operator alone; an item's page opened before goes on. */
export function openWebPage(
  config: WebPageConfig,
  item: WebPageItem | null = null,
  isQuick = false,
): WebPage {
  const { itemId, scheduleId } = item ?? { itemId: null, scheduleId: null }
  const before = [...open.values()].find(
    (entry) => itemId !== null && entry.page.itemId === itemId,
  )
  if (before) {
    if (before.openedWith === config.url && before.page.status !== 'failed') {
      before.usedAt = Date.now()
      before.names = callAnew(before.names, config)
      const { url, title } = before.page
      update(before, {
        scheduleId,
        title: titleOf(before.names, url, title),
      })
      return before.page
    }
    // Its address was changed. The page on the screens stays there until
    // something is shown in its place.
    if (before.page.id === presentedPage()) update(before, { itemId: null })
    else closeWebPage(before.page.id)
  }
  makeRoom()

  const page: WebPage = {
    id: crypto.randomUUID(),
    itemId,
    scheduleId,
    isQuick,
    url: config.url,
    title: config.title,
    status: 'loading',
    error: null,
    canGoBack: false,
    zoom: 100,
    muted: false,
    volume: 100,
    section: null,
  }
  const entry: OpenWebPage = {
    page,
    openedWith: config.url,
    token: crypto.randomUUID(),
    stream: createPageStream(),
    sectionStream: createPageStream(),
    chosenSection: null,
    usedAt: Date.now(),
    asked: false,
    siteAnswers: false,
    loaded: false,
    moves: 0,
    names: namesOf(config),
    timer: setTimeout(() => fail(entry, 'stopped'), LOADS_WITHIN_MS),
  }
  open.set(page.id, entry)
  logger.info(`Opening web page ${page.id}`)
  askForPage(entry)
  if (!entry.asked) {
    setTimeout(() => {
      if (!entry.asked) fail(entry, 'no_app')
    }, LINKS_WITHIN_MS)
  }
  canReachSite(config.url).then((answers) => {
    if (open.get(page.id) !== entry) return
    if (!answers && !entry.siteAnswers) return fail(entry, 'unreachable')
    entry.siteAnswers = true
    readyWhenLoaded(entry)
  })
  broadcastWebPagesChanged()
  return page
}

/** The control room's button opens another one from now on; this one stays as it is. */
export function letGoOfQuickPage(id: string) {
  const entry = open.get(id)
  if (entry) update(entry, { isQuick: false })
}

/** Closes a page for good: its web view, its picture and its sound. */
export function closeWebPage(id: string) {
  const entry = open.get(id)
  if (!entry) return
  open.delete(id)
  clearTimeout(entry.timer)
  toShell({ type: 'close', page: id })
  closeStreams(entry)
  logger.info(`Web page ${id} closed`)
  broadcastWebPagesChanged()
}

export function closeAllWebPages() {
  for (const id of [...open.keys()]) closeWebPage(id)
}

/** A page's name may lead to this computer, whatever it is called. */
async function failIfLeadsHere(entry: OpenWebPage, hostname: string) {
  if (!(await leadsHere(hostname))) return
  if (open.get(entry.page.id) !== entry) return
  if (entry.page.status !== 'failed') fail(entry, 'own')
}

/** What the desktop app says about a page. */
export function takeShellReport(report: ShellReport) {
  const entry = open.get(report.page)
  if (!entry) return
  if (report.gone) return fail(entry, 'stopped')
  if (report.notLoaded) {
    if (entry.page.status === 'loading') return fail(entry, 'unreachable')
    entry.names.headedFor = null
    return update(entry, { error: 'unreachable' })
  }
  const { url, title, canGoBack } = report
  const at = url ?? entry.page.url
  // The page that was there took its title with it. (Loaded, it may still move
  // its own address on: it says its title no second time.)
  const isNewPage = !report.loaded && at !== entry.page.url
  // The web view refuses its own computer's pages; this says so if it didn't.
  if (url && URL.canParse(url)) {
    const { hostname } = new URL(url)
    if (isOwnHost(hostname)) return fail(entry, 'own')
    void failIfLeadsHere(entry, hostname)
  }
  update(entry, {
    ...(url !== undefined && { url }),
    ...((title || isNewPage) && { title: titleOf(entry.names, at, title) }),
    ...(canGoBack !== undefined && { canGoBack }),
    // It went on somewhere: what didn't load before is over.
    ...(url !== undefined && url !== entry.page.url && { error: null }),
  })
  entry.names = followNames(entry.names, entry.page, !!report.loaded)
  if (report.loaded) {
    entry.loaded = true
    readyWhenLoaded(entry)
  }
}

/**
 * A move of an open page that takes a while to get ready. The answer says
 * whether it is still the last one asked for: a later one stands.
 */
export function startMove(id: string): () => boolean {
  const entry = open.get(id)
  if (!entry) return () => false
  entry.moves += 1
  const move = entry.moves
  return () => open.get(id) === entry && entry.moves === move
}

/** Goes on from an open page: what didn't load before is over. */
export function moveWebPage(
  id: string,
  command: { type: 'back' | 'reload' } | { type: 'navigate'; url: string },
) {
  const entry = open.get(id)
  if (!entry) return
  entry.moves += 1
  // Where it goes now was asked, whatever the address before it answers.
  if (command.type === 'navigate') {
    entry.siteAnswers = true
    entry.names.headedFor = command.url
  }
  if (entry.page.error) update(entry, { error: null })
  toShell({ ...command, page: id })
}

/**
 * What the screens show of a page for the section chosen of it: a page zoomed in
 * is enlarged less for its section, which then takes in more, to fill them still.
 */
const fillingSection = (chosen: WebPageSection | null, zoom: number) =>
  chosen && sectionAtLeast(chosen, zoom / LARGEST_ZOOM)

export function setWebPageZoom(id: string, percent: number) {
  const entry = open.get(id)
  if (!entry) return
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(percent)))
  const section = fillingSection(entry.chosenSection, zoom)
  if (section?.width !== entry.page.section?.width) {
    toShell({ type: 'section', page: id, section })
  }
  toShell({ type: 'zoom', page: id, percent: zoom })
  update(entry, { zoom, section })
}

/** Chooses the part of a page the screens show, or (null) the whole of it. */
export function setWebPageSection(id: string, chosen: WebPageSection | null) {
  const entry = open.get(id)
  if (!entry) return
  const before = streamForScreens(entry)
  const section = fillingSection(chosen, entry.page.zoom)
  entry.chosenSection = chosen
  toShell({ type: 'section', page: id, section })
  forgetPictures(entry)
  update(entry, { section })
  const now = streamForScreens(entry)
  if (now === before) return
  before.closeScreens()
  before.moveMjpegGuests(now)
}

export function setWebPageMuted(id: string, muted: boolean) {
  const entry = open.get(id)
  if (!entry) return
  update(entry, { muted })
}

/** Whoever moves the volume wants to hear it: its sound is on from then on. */
export function setWebPageVolume(id: string, percent: number) {
  const entry = open.get(id)
  if (!entry) return
  const volume = Math.max(0, Math.min(100, Math.round(percent)))
  toShell({ type: 'volume', page: id, percent: volume })
  update(entry, { volume, muted: false })
}
