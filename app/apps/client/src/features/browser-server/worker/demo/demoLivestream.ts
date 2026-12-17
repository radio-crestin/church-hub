import { getVisibleScenes } from '../../../../../../server/src/service/livestream/obs/scenes'
import { obsConnection } from '../../../../../../server/src/service/livestream/obs/websocket-client'
import {
  broadcastLivestreamStatus,
  broadcastOBSStreamingStatus,
  setLivestreamStatusProvider,
  setOBSStatusProvider,
} from '../../../../../../server/src/websocket'

/** Where the church PC's OBS listens by default: what its page shows. */
const OBS = { host: '127.0.0.1', port: 4455 }

let liveSince: number | null = null

const connection = () => ({ connected: true, ...OBS, updatedAt: Date.now() })
const streaming = () => ({
  isStreaming: liveSince !== null,
  isRecording: false,
  updatedAt: Date.now(),
})
const livestream = () => ({
  isLive: liveSince !== null,
  broadcastId: null,
  broadcastUrl: null,
  title: null,
  startedAt: liveSince,
  updatedAt: Date.now(),
})

const json = (data: unknown) => Promise.resolve(Response.json({ data }))

function goLive(live: boolean): Promise<Response> {
  liveSince = live ? Date.now() : null
  broadcastOBSStreamingStatus(streaming())
  broadcastLivestreamStatus(livestream())
  return json({ success: true, broadcast: null })
}

/**
 * The demo's stand-in for the church PC's OBS and YouTube: OBS connected,
 * YouTube signed in, and a stream that starts and stops with nothing sent
 * anywhere. Its scenes switch on the server itself, which keeps the
 * current one without OBS (demoServes). Null: a route it leaves to the
 * server or refuses.
 */
export function answerDemoLivestream(
  url: URL,
  init?: RequestInit,
): Promise<Response> | null {
  const method = init?.method ?? 'GET'
  switch (`${method} ${url.pathname}`) {
    case 'GET /api/livestream/obs/status':
      return json({ ...connection(), ...streaming() })
    case 'GET /api/livestream/youtube/status':
      return json({ isAuthenticated: true })
    case 'GET /api/livestream/youtube/broadcast/active':
      return json(null)
    case 'POST /api/livestream/obs/stream/start':
      return goLive(true)
    case 'POST /api/livestream/obs/stream/stop':
      return goLive(false)
    default:
      return null
  }
}

/**
 * The stand-in's OBS shows its first scene, and a page that connects hears
 * its OBS and stream, as on the PC.
 */
export async function startDemoLivestream(): Promise<void> {
  const [first] = await getVisibleScenes()
  if (first) obsConnection.setCurrentScene(first.obsSceneName)
  setOBSStatusProvider(() => ({
    connection: connection(),
    streaming: streaming(),
    currentScene: obsConnection.getCurrentScene(),
  }))
  setLivestreamStatusProvider(livestream)
}
