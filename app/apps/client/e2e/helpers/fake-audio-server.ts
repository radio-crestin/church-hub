/**
 * A stand-in for the desktop app's audio server (Tauri's rodio player on
 * 127.0.0.1:3199), for the suite's server to "play" music in a browser-only
 * run: it answers the same HTTP calls and keeps a clock, without any sound.
 * A spec starts it with startFakeAudioServer (fake-audio.ts) on the port the
 * test server looks at; the server takes it on at its first music command.
 *
 * Like the real one, it refuses to play a file that isn't there, and a WAV (a
 * MIDI file's audio) lasts as long as it is; anything else, three minutes.
 *
 * GET /calls lists the commands it was sent, so a spec can count them, and
 * GET /polls how often it was asked for its state.
 *
 * Usage: bun e2e/helpers/fake-audio-server.ts <port>
 */

import { closeSync, existsSync, openSync, readSync, statSync } from 'node:fs'

const TRACK_SECONDS = 180
const WAV_HEADER_BYTES = 44

const port = Number(process.argv[2])
if (!port) throw new Error('usage: bun fake-audio-server.ts <port>')

let currentFile: string | null = null
let trackSeconds = TRACK_SECONDS
let isPlaying = false
let isMuted = false
let volume = 50
let offset = 0
let startedAt = 0
const calls: { path: string; body: Record<string, unknown> }[] = []
let statePolls = 0

const currentTime = () =>
  Math.min(
    trackSeconds,
    offset + (isPlaying ? (Date.now() - startedAt) / 1000 : 0),
  )

function secondsOf(path: string): number {
  if (!path.endsWith('.wav') || !existsSync(path)) return TRACK_SECONDS
  const header = Buffer.alloc(WAV_HEADER_BYTES)
  const file = openSync(path, 'r')
  readSync(file, header)
  closeSync(file)
  const bytesPerSecond = header.readUInt32LE(28)
  return (statSync(path).size - WAV_HEADER_BYTES) / bytesPerSecond
}

function seekTo(time: number, playing: boolean) {
  offset = time
  startedAt = Date.now()
  isPlaying = playing
}

const actions: Record<string, (body: Record<string, unknown>) => void> = {
  '/play': (body) => {
    currentFile = String(body.path)
    trackSeconds = secondsOf(currentFile)
    seekTo(0, true)
  },
  '/pause': () => seekTo(currentTime(), false),
  '/resume': () => seekTo(currentTime(), currentFile !== null),
  '/stop': () => {
    currentFile = null
    seekTo(0, false)
  },
  '/seek': (body) => seekTo(Number(body.time), isPlaying),
  '/volume': (body) => {
    volume = Number(body.level)
  },
  '/mute': (body) => {
    isMuted = Boolean(body.muted)
  },
}

Bun.serve({
  port,
  hostname: '127.0.0.1',
  async fetch(req) {
    const { pathname } = new URL(req.url)
    if (pathname === '/health') return Response.json({ ok: true })
    if (pathname === '/calls') return Response.json(calls)
    if (pathname === '/polls') return Response.json({ state: statePolls })
    if (pathname === '/state') {
      statePolls++
      return Response.json({
        is_playing: isPlaying && currentTime() < trackSeconds,
        current_time: currentTime(),
        duration: currentFile ? trackSeconds : 0,
        volume,
        is_muted: isMuted,
        current_file: currentFile,
      })
    }
    const action = actions[pathname]
    if (req.method !== 'POST' || !action) {
      return new Response('not found', { status: 404 })
    }
    const body =
      req.headers.get('content-length') === '0'
        ? {}
        : await req.json().catch(() => ({}))
    calls.push({ path: pathname, body })
    if (pathname === '/play' && !existsSync(String(body.path))) {
      // As the desktop app's audio server answers it (tauri/src/audio.rs)
      return Response.json(
        { error: 'Failed to open file: No such file or directory' },
        { status: 500 },
      )
    }
    action(body)
    return Response.json({ ok: true })
  },
})

// biome-ignore lint/suspicious/noConsole: startFakeAudioServer waits for this line
console.log(`[fake-audio] listening on 127.0.0.1:${port}`)
