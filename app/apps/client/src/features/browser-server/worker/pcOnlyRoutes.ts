/**
 * What only the church PC can do: its hardware (OBS, the mixer, MIDI,
 * audio, screen share), its files (music, backups, the database file, logs,
 * PowerPoint conversion, the gallery and the MIDI files of programs), its
 * network (remote access, LAN addresses, downloads from sites that don't
 * let a browser read them: the Bibles on GitHub), live translation and AI
 * (the PC's keys), the song sources' bucket publishing and the church's
 * public page (published from the PC, which holds its songs share). In a
 * browser these routes answer 503 `needs_church_pc`; the pages that need
 * them say so (PcOnlyPageGate), and the app hides what else leads to them.
 * A gallery file itself is read from the church's bucket (cloudMediaResponse),
 * before this list is asked.
 */
const PC_ONLY_PREFIXES = [
  '/api/backup',
  '/api/bible/ai-search',
  '/api/bible/available',
  '/api/bible/download',
  '/api/convert',
  '/api/database',
  '/api/live-translation',
  '/api/livestream',
  '/api/logs',
  '/api/media/backgrounds',
  '/api/midi',
  '/api/music',
  '/api/network',
  '/api/presentation/temporary-image',
  '/api/presentation/temporary-video',
  '/api/public-page',
  '/api/remote-access',
  '/api/screen-links/endpoints',
  '/api/screen-share',
  '/api/shared-screens',
  '/api/song-sources',
  '/api/songs/ai-search',
  '/api/songs/correct-lyrics',
]

/** A program item's MIDI file: stored, timed and played on the PC. */
const PROGRAM_ITEM_MIDI = /^\/api\/schedules\/\d+\/items\/\d+\/midi(\/|$)/

const NEEDS_CHURCH_PC = 'needs_church_pc'

export function needsChurchPc(pathname: string): boolean {
  return (
    PROGRAM_ITEM_MIDI.test(pathname) ||
    PC_ONLY_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
  )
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
