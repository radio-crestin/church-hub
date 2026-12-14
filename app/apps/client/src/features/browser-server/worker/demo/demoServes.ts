/**
 * The church PC's routes the demo's server answers as the PC does: the
 * music library (its sample hymns, its playlists) and player, and what the
 * live stream page reads that the server keeps itself (its settings and
 * scenes, in its database; its stream engine and upload, idle). Adding a
 * music folder reads the PC's disk: not in the demo.
 */
export function demoServes(url: URL, method: string): boolean {
  const { pathname } = url
  if (pathname.startsWith('/api/music/folders')) return method === 'GET'
  if (pathname.startsWith('/api/music/')) return true
  if (method === 'POST') return SWITCH_SCENE.test(pathname)
  return method === 'GET' && DEMO_LIVESTREAM_READS.includes(pathname)
}

/** Switching a scene: the server keeps the current one without OBS. */
const SWITCH_SCENE = /^\/api\/livestream\/obs\/scene\/[^/]+$/

const DEMO_LIVESTREAM_READS = [
  '/api/livestream/obs/scenes',
  '/api/livestream/obs/config',
  '/api/livestream/obs/scene-automation',
  '/api/livestream/youtube/config',
  '/api/livestream/source/config',
  '/api/livestream/source/status',
  '/api/livestream/hls/config',
  '/api/livestream/hls/status',
]
