import type { RequestContext } from '../../middleware/types'
import { getScenes } from '../../service/livestream/obs/scenes'
import type { OBSScene } from '../../service/livestream/types'
import { isShareOnScreens } from '../../service/screen-share/followShareOnScreens'
import {
  getStreamTemplate,
  isOnStream,
  listStreamScreens,
  readStreamView,
  streamShowsNext,
} from '../../service/stream-screens'
import { isWebPageOnScreens } from '../../service/web-pages'
import type { FetchServer } from '../fetchServer'

/** Who a livestream screen is, to the routes that serve it a file. */
export const STREAM_SCREEN_CONTEXT: RequestContext = {
  authType: 'user',
  permissions: ['displays.view'],
}

const SCREEN = /^\/api\/screens\/(\d+)$/
const TEMPLATE = /^\/api\/slide-templates\/(\d+)$/
const NEXT_VERSE = /^\/api\/bible\/next-verse\/\d+$/
const MEDIA = /^\/api\/media\/backgrounds\/([^/]+)$/
const THEME_MEDIA = /^\/api\/media\/theme-backgrounds\/[^/]+$/
const SHARE = /^\/api\/screen-share\/stream(\.mjpg)?$/
const WEB_PAGE = /^\/api\/web-pages\/([0-9a-f-]{36})\/stream(\.mjpg)?$/

const answer = (data: unknown) =>
  data
    ? Response.json({ data })
    : Response.json({ error: 'Not on the livestream' }, { status: 404 })

/** The OBS scene on now, by which a screen picks its look; no other, nor its set-up. */
async function currentSceneAlone(): Promise<OBSScene[]> {
  return (await getScenes())
    .filter(({ isCurrent }) => isCurrent)
    .map(({ id, obsSceneName }) => ({
      id,
      obsSceneName,
      displayName: obsSceneName,
      isVisible: true,
      sortOrder: 0,
      shortcuts: [],
      contentTypes: [],
      isCurrent: true,
    }))
}

/**
 * What a livestream screen (OBS on another computer) reads with no
 * encryption: a response, or `serve` for a file its own route serves. Null:
 * not one of its requests. Read only, and only what is on the stream: this
 * list is all there is (docs/direct-link.md).
 */
export async function streamScreenDoor(
  req: Request,
  url: URL,
  server: FetchServer,
): Promise<Response | 'serve' | 'upgraded' | null> {
  if (req.method !== 'GET' && req.method !== 'HEAD') return null
  const { pathname } = url
  const isAsked =
    pathname === '/ws' ||
    pathname === '/api/presentation/state' ||
    pathname === '/api/presentation/highlights' ||
    pathname === '/api/livestream/obs/scenes' ||
    pathname === '/api/auth/me' ||
    [SCREEN, TEMPLATE, NEXT_VERSE, MEDIA, THEME_MEDIA, SHARE, WEB_PAGE].some(
      (path) => path.test(pathname),
    )
  if (!isAsked) return null
  const screens = listStreamScreens()
  if (pathname === '/ws') {
    // With no livestream screen it is closed as it opens (openStreamSocket):
    // enough for a page left open from before to ask again, and load again.
    const data = { clientId: '', streamScreen: true as const }
    return server.upgrade(req, { data }) ? 'upgraded' : null
  }
  if (screens.length === 0) return null

  const screenId = pathname.match(SCREEN)?.[1]
  if (screenId) {
    return answer(screens.find(({ id }) => id === Number(screenId)))
  }
  if (pathname === '/api/presentation/state') return answer(readStreamView())
  if (pathname === '/api/presentation/highlights') {
    return answer(readStreamView().slideHighlights)
  }
  if (pathname === '/api/livestream/obs/scenes') {
    return answer(await currentSceneAlone())
  }
  // Nobody is signed in here, whoever was before (the page asks).
  if (pathname === '/api/auth/me') return Response.json({ data: null })
  const templateId = pathname.match(TEMPLATE)?.[1]
  if (templateId) return answer(getStreamTemplate(Number(templateId)))
  if (NEXT_VERSE.test(pathname))
    return streamShowsNext(screens) ? 'serve' : null
  const mediaId = pathname.match(MEDIA)?.[1]
  if (mediaId) return isOnStream(decodeURIComponent(mediaId)) ? 'serve' : null
  if (SHARE.test(pathname)) return isShareOnScreens() ? 'serve' : null
  const pageId = pathname.match(WEB_PAGE)?.[1]
  if (pageId) return isWebPageOnScreens(pageId) ? 'serve' : null
  return 'serve'
}
