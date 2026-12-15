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
 * What the landing's demo simulates on its own server: the mixer (the demo
 * mixer, an X32 in memory), but never a search of the network for one.
 */
const DEMO_SIMULATED_PREFIXES = ['/api/mixing']
const DEMO_PC_ONLY_PREFIXES = ['/api/mixing/discover']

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

/** The same in the demo, less what it simulates. */
export function needsChurchPcInDemo(pathname: string): boolean {
  if (underAny(pathname, DEMO_PC_ONLY_PREFIXES)) return true
  return !underAny(pathname, DEMO_SIMULATED_PREFIXES) && needsChurchPc(pathname)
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
