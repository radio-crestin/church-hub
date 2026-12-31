import { SOCKET_UPGRADED } from './screen-share'
import type { FetchServer } from '../http/fetchServer'
import { isLocalhost } from '../middleware/auth'
import type { CheckPermission } from '../middleware/route-permissions'
import { linkBehind } from '../service/remote-access/linkSockets'
import { inBandViewer } from '../service/screen-share/inBandViewer'
import {
  canReachSite,
  findOpenWebPage,
  forgetWebPage,
  getUsedWebPages,
  isShellLinked,
  isShellToken,
  isWaitingToShow,
  isWebPageOnScreens,
  listWebPages,
  moveWebPage,
  muteWebPage,
  openQuickPage,
  openWebPage,
  parseTypedAddress,
  parseWebPageAddress,
  parseWebPageSection,
  setWebPageSection,
  setWebPageZoom,
  showWebPage,
  startMove,
  takeOffAndClose,
  turnWebPageVolume,
  type WebPage,
} from '../service/web-pages'
import {
  GUEST,
  OPERATOR,
  type WebPageSocket,
} from '../service/web-pages/sockets'
import { createLogger } from '../utils/logger'
import { getRequestPeer, isLoopbackAddress } from '../utils/request-peer'
import { broadcastPresentationState, type WebSocketData } from '../websocket'
import { socketTokens } from '../websocket/socketAuth'
import { watchAccess } from '../websocket/watchAccess'

const logger = createLogger('web-pages')

type HandleCors = (req: Request, res: Response) => Response

const PATH = '/api/web-pages'
const PAGE_PATH = /^\/api\/web-pages\/([0-9a-f-]{36})\/([a-z.-]+)$/

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function upgrade(
  req: Request,
  server: FetchServer,
  webPage: WebPageSocket,
  data: Omit<WebSocketData, 'clientId' | 'webPage'> = {},
): Response | typeof SOCKET_UPGRADED {
  const upgraded = server.upgrade(req, {
    data: {
      clientId: '',
      link: linkBehind(req),
      webPage,
      ...data,
    },
  })
  return upgraded
    ? SOCKET_UPGRADED
    : json({ error: 'WebSocket upgrade expected' }, 400)
}

const toClient = (page: WebPage) => ({
  ...page,
  isWaiting: isWaitingToShow(page.id),
})

async function openPage(req: Request): Promise<Response> {
  const body = (await req.json().catch(() => ({}))) as {
    address?: unknown
    title?: unknown
    itemId?: unknown
    scheduleId?: unknown
  }
  if (typeof body.address !== 'string') return json({ error: 'address' }, 400)
  // What can never be shown is said first, whether or not the app is there.
  const { url, error } = await parseWebPageAddress(body.address)
  if (error !== undefined) return json({ error }, 422)
  if (!isShellLinked()) return json({ error: 'no_app' }, 409)
  const title = typeof body.title === 'string' ? body.title.trim() : ''
  const { itemId, scheduleId } = body
  const page = openWebPage(
    { url, title: title || new URL(url).hostname },
    Number.isInteger(itemId) && Number.isInteger(scheduleId)
      ? { itemId: itemId as number, scheduleId: scheduleId as number }
      : null,
  )
  return json({ data: toClient(page) })
}

/** What one does to an open page; null for an action there is none of. */
async function actOnPage(
  req: Request,
  page: WebPage,
  action: string,
): Promise<Response | null> {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
  switch (action) {
    case 'show':
      broadcastPresentationState(showWebPage(page.id))
      break
    case 'close':
      takeOffAndClose(page.id)
      return json({ data: null })
    case 'back':
    case 'reload':
      moveWebPage(page.id, { type: action })
      break
    case 'navigate': {
      const isLastMove = startMove(page.id)
      const { url, error } = await parseTypedAddress(String(body.address))
      if (error !== undefined) return json({ error }, 422)
      // The page stays where it is, on the screens too.
      const answers = await canReachSite(url)
      // Another move was asked for meanwhile: that one stands.
      if (!isLastMove()) break
      if (!answers) return json({ error: 'unreachable' }, 422)
      moveWebPage(page.id, { type: 'navigate', url })
      break
    }
    case 'zoom':
      if (!Number.isFinite(body.percent)) return json({ error: 'percent' }, 400)
      setWebPageZoom(page.id, body.percent as number)
      break
    case 'section': {
      const section = parseWebPageSection(body.section)
      if (!section && body.section !== null) {
        return json({ error: 'section' }, 400)
      }
      setWebPageSection(page.id, section)
      break
    }
    case 'mute':
      muteWebPage(page.id, body.muted === true)
      break
    case 'volume':
      if (!Number.isFinite(body.percent)) return json({ error: 'percent' }, 400)
      turnWebPageVolume(page.id, body.percent as number)
      break
    default:
      return null
  }
  const now = findOpenWebPage(page.id)?.page
  return json({ data: now ? toClient(now) : null })
}

/** The sockets and the picture of one page. */
function watchPage(
  req: Request,
  url: URL,
  server: FetchServer,
  checkPermission: CheckPermission,
  id: string,
  what: string,
): Response | typeof SOCKET_UPGRADED | null {
  const entry = findOpenWebPage(id)
  if (!entry) return json({ error: 'Web page not open' }, 404)

  if (what === 'ingest' || what === 'ingest-section') {
    if (url.searchParams.get('token') !== entry.token) {
      logger.warning('Picture refused: wrong token')
      return json({ error: 'Invalid token' }, 403)
    }
    const screenShareVideo = url.searchParams.get('video') !== '0'
    const isSection = what === 'ingest-section'
    const ingest = { role: 'ingest', page: id, isSection } as const
    return upgrade(req, server, ingest, { screenShareVideo })
  }

  // Looked up again while a stream is open (watchAccess).
  const who = { local: isLocalhost(req), tokens: socketTokens(req, url) }
  const notOperator = checkPermission('control_room.control')
  if (what === 'input') {
    return notOperator ?? upgrade(req, server, { role: 'input', page: id }, who)
  }
  if (what !== 'stream' && what !== 'stream.mjpg') return null

  // Off the screens a page is the operator's alone (they may be signing in),
  // and so is what is beside the section they chose, on their own screens too.
  const guest = notOperator !== null || url.searchParams.get('as') === 'screen'
  if (guest) {
    const notViewer = notOperator && checkPermission('displays.view')
    if (notViewer) return notViewer
    if (!isWebPageOnScreens(id))
      return json({ error: 'Not on the screens' }, 403)
  }
  const isSection = guest && entry.page.section !== null
  const stream = isSection ? entry.sectionStream : entry.stream
  return what === 'stream'
    ? upgrade(
        req,
        server,
        { role: 'viewer', page: id, guest, isSection },
        { ...who, inBand: inBandViewer(url) },
      )
    : stream.openMjpegStream({
        guest,
        watch: (end) => watchAccess(who, guest ? GUEST : OPERATOR, end),
      })
}

export async function handleWebPageRoutes(
  req: Request,
  url: URL,
  server: FetchServer,
  handleCors: HandleCors,
  checkPermission: CheckPermission,
): Promise<Response | typeof SOCKET_UPGRADED | null> {
  if (url.pathname !== PATH && !url.pathname.startsWith(`${PATH}/`)) return null
  const answer = (
    response: Response | typeof SOCKET_UPGRADED | null,
  ): Response | typeof SOCKET_UPGRADED => {
    if (response === SOCKET_UPGRADED) return response
    return handleCors(req, response ?? json({ error: 'Not found' }, 404))
  }

  // GET /api/web-pages/shell?token= - The desktop app's link (shellLink.ts)
  if (req.method === 'GET' && url.pathname === `${PATH}/shell`) {
    const peer = getRequestPeer(req)
    const isHere = !!peer && isLoopbackAddress(peer)
    if (!isHere || !isShellToken(url.searchParams.get('token'))) {
      logger.warning('A desktop app without the token was refused')
      return answer(json({ error: 'Invalid token' }, 403))
    }
    return answer(upgrade(req, server, { role: 'shell' }))
  }

  const page = url.pathname.match(PAGE_PATH)
  if (page && req.method === 'GET') {
    const [, id, what] = page as unknown as [string, string, string]
    return answer(watchPage(req, url, server, checkPermission, id, what))
  }

  const denied = checkPermission('control_room.control')
  if (denied) return denied

  // GET /api/web-pages - The open pages, and the ones used before
  if (req.method === 'GET' && url.pathname === PATH) {
    return answer(
      json({
        data: {
          isAvailable: isShellLinked(),
          pages: listWebPages().map(toClient),
          used: getUsedWebPages(),
        },
      }),
    )
  }

  // DELETE /api/web-pages/used?url= - Forgets a page used before
  if (req.method === 'DELETE' && url.pathname === `${PATH}/used`) {
    forgetWebPage(url.searchParams.get('url') ?? '')
    return answer(json({ data: getUsedWebPages() }))
  }

  // POST /api/web-pages/open - Opens a page for the operator alone
  if (req.method === 'POST' && url.pathname === `${PATH}/open`) {
    return answer(await openPage(req))
  }

  // POST /api/web-pages/quick - The page of the control room's own button
  if (req.method === 'POST' && url.pathname === `${PATH}/quick`) {
    if (!isShellLinked()) return answer(json({ error: 'no_app' }, 409))
    return answer(json({ data: toClient(openQuickPage()) }))
  }

  // POST /api/web-pages/:id/{show,close,back,reload,navigate,zoom,section,mute,volume}
  if (page && req.method === 'POST') {
    const [, id, action] = page as unknown as [string, string, string]
    const entry = findOpenWebPage(id)
    if (!entry) return answer(json({ error: 'Web page not open' }, 404))
    return answer(await actOnPage(req, entry.page, action))
  }

  return answer(null)
}
