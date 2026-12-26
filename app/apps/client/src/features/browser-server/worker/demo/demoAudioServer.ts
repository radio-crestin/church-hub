import { eq } from 'drizzle-orm'

import { getDatabase, musicFiles } from '../../../../../../server/src/db'

/** A track whose length the library doesn't know plays this long. */
const UNKNOWN_SECONDS = 180

let currentFile: string | null = null
let duration = 0
let isPlaying = false
let isMuted = false
let volume = 50
let offset = 0
let startedAt = 0
/** When the stop that is fading out ends (epoch ms). */
let stopsAt: number | null = null

const currentTime = () =>
  Math.min(duration, offset + (isPlaying ? (Date.now() - startedAt) / 1000 : 0))

function seekTo(time: number, playing: boolean): void {
  offset = time
  startedAt = Date.now()
  isPlaying = playing
}

function trackSeconds(path: string): number {
  const file = getDatabase()
    .select({ duration: musicFiles.duration })
    .from(musicFiles)
    .where(eq(musicFiles.path, path))
    .get()
  return file?.duration ?? UNKNOWN_SECONDS
}

function stop(): void {
  stopsAt = null
  currentFile = null
  duration = 0
  seekTo(0, false)
}

const ACTIONS: Record<string, (body: Record<string, unknown>) => void> = {
  '/play': (body) => {
    stopsAt = null
    currentFile = String(body.path)
    duration = trackSeconds(currentFile)
    seekTo(0, true)
  },
  '/pause': () => seekTo(currentTime(), false),
  '/resume': () => {
    stopsAt = null
    seekTo(currentTime(), currentFile !== null)
  },
  '/stop': (body) => {
    const fadeSeconds = Number(body.fadeSeconds ?? 0)
    if (fadeSeconds > 0 && isPlaying) stopsAt = Date.now() + fadeSeconds * 1000
    else stop()
  },
  '/seek': (body) => seekTo(Number(body.time), isPlaying),
  '/volume': (body) => {
    volume = Number(body.level)
  },
  '/mute': (body) => {
    isMuted = Boolean(body.muted)
  },
}

function state() {
  return {
    is_playing: isPlaying && stopsAt === null && currentTime() < duration,
    is_stopping: stopsAt !== null,
    current_time: currentTime(),
    duration,
    volume,
    is_muted: isMuted,
    current_file: currentFile,
  }
}

/**
 * The demo's stand-in for the church PC's audio server (the desktop app's
 * player the server's music player drives over HTTP): it answers the same
 * calls and keeps a clock, so the demo's player plays, moves on and shows
 * its progress as the PC's does. The page plays the sound (DemoMusicSound).
 */
export async function answerAudioRequest(request: Request): Promise<Response> {
  const { pathname } = new URL(request.url)
  if (stopsAt !== null && Date.now() >= stopsAt) stop()
  if (pathname === '/health') return Response.json({ ok: true })
  if (pathname === '/state') return Response.json(state())
  const action = ACTIONS[pathname]
  if (request.method !== 'POST' || !action) {
    return new Response('not found', { status: 404 })
  }
  action(await request.json().catch(() => ({})))
  return Response.json({ ok: true })
}
