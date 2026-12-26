/**
 * What only the church PC can do: its hardware (OBS, the mixer, MIDI,
 * audio, screen share), its files (music, backups, the database file, logs,
 * PowerPoint conversion, the MIDI files of programs, login passwords), its network (remote access, LAN addresses, downloads from
 * sites that don't let a browser read them: the Bibles on GitHub), live
 * translation and AI (the PC's keys), the song sources' bucket publishing,
 * the church's public page (published from the PC, which holds its songs
 * share), webhooks (the PC's server sends them), the chat between the
 * worship team and the control room (its messages are kept on the PC) and
 * proposals to its control room (kept on the PC). In a browser these routes answer 503 `needs_church_pc`;
 * the pages that need them say so (PcOnlyPageGate), and the app hides what
 * else leads to them. The gallery isn't here: its files are kept in the
 * church's storage, which the browser's server uploads to and reads from.
 */
const PC_ONLY_PREFIXES = [
  '/api/access-links',
  '/api/backup',
  '/api/bible/ai-search',
  '/api/bible/available',
  '/api/bible/download',
  '/api/chat',
  '/api/convert',
  '/api/database',
  '/api/live-translation',
  '/api/livestream',
  '/api/logs',
  '/api/midi',
  '/api/automations',
  '/api/mixing',
  '/api/music',
  '/api/network',
  '/api/proposals',
  '/api/public-page',
  '/api/remote-access',
  '/api/screen-links/endpoints',
  '/api/screen-share',
  '/api/shared-screens',
  '/api/song-sources',
  '/api/songs/ai-search',
  '/api/songs/correct-lyrics',
  '/api/webhooks',
]

/**
 * A program item's MIDI file (stored, timed and played on the PC) and a
 * login password (it stays on the PC, never synced).
 */
const PC_ONLY_PATHS = [
  /^\/api\/schedules\/\d+\/items\/\d+\/midi(\/|$)/,
  /^\/api\/users\/\d+\/password$/,
]

/**
 * What the demo simulates on its own server: the mixer (the demo mixer, an
 * X32 in memory), but never a search of the network for one; the music
 * library (its sample hymns, its playlists) and player, but never a folder
 * added from the PC's disk; and what the live stream page reads that the
 * server keeps itself (its settings and scenes; its stream engine and
 * upload, idle) and a scene switched (kept without OBS). Its OBS and
 * YouTube are stand-ins (demo/demoLivestream).
 */
const DEMO_SIMULATED_PREFIXES = [
  '/api/automations',
  '/api/mixing',
  '/api/music',
]
const DEMO_PC_ONLY_PREFIXES = ['/api/mixing/discover']
const DEMO_READ_ONLY_PREFIXES = ['/api/music/folders']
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
const DEMO_SCENE_SWITCH = /^\/api\/livestream\/obs\/scene\/[^/]+$/

const NEEDS_CHURCH_PC = 'needs_church_pc'

const underAny = (pathname: string, prefixes: string[]) =>
  prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )

export function needsChurchPc(pathname: string): boolean {
  return (
    PC_ONLY_PATHS.some((path) => path.test(pathname)) ||
    underAny(pathname, PC_ONLY_PREFIXES)
  )
}

/**
 * The same in the phone app, whose screens are the church PC's: what it
 * shows here would light up on the phone and never on the projector.
 */
export function needsChurchPcOnPhone(
  pathname: string,
  method: string,
): boolean {
  return (
    needsChurchPc(pathname) ||
    (method !== 'GET' && underAny(pathname, ['/api/presentation']))
  )
}

function simulatedInDemo(pathname: string, method: string): boolean {
  if (underAny(pathname, DEMO_PC_ONLY_PREFIXES)) return false
  if (underAny(pathname, DEMO_READ_ONLY_PREFIXES)) return method === 'GET'
  if (underAny(pathname, DEMO_SIMULATED_PREFIXES)) return true
  if (method === 'POST') return DEMO_SCENE_SWITCH.test(pathname)
  return method === 'GET' && DEMO_LIVESTREAM_READS.includes(pathname)
}

/** The same in the demo, less what it simulates. */
export function needsChurchPcInDemo(pathname: string, method: string): boolean {
  return needsChurchPc(pathname) && !simulatedInDemo(pathname, method)
}

export function needsChurchPcResponse(): Response {
  return new Response(
    JSON.stringify({
      error: 'This needs the church computer',
      code: NEEDS_CHURCH_PC,
    }),
    { status: 503, headers: { 'Content-Type': 'application/json' } },
  )
}
