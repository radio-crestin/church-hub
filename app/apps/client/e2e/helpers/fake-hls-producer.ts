import { mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const PACKET = 188
/** Each segment's packets: one video PES with its PTS, then padding. */
const PACKETS_PER_SEGMENT = 40
const VIDEO_PID = 0x100

/** The PES header's five PTS bytes: 33 bits with marker bits between. */
function ptsBytes(pts: number): number[] {
  const high = Math.floor(pts / 2 ** 30) & 0x07
  const middle = Math.floor(pts / 2 ** 15) & 0x7fff
  const low = pts % 2 ** 15
  return [
    0x21 | (high << 1),
    middle >> 7,
    ((middle & 0x7f) << 1) | 1,
    low >> 7,
    ((low & 0x7f) << 1) | 1,
  ]
}

/**
 * A small but valid MPEG-TS segment: 188-byte packets on one video PID, the
 * first starting a PES (stream 0xE0) with `pts`, the rest payload padding.
 */
export function mpegTsSegment(pts: number): Buffer {
  const bytes = Buffer.alloc(PACKET * PACKETS_PER_SEGMENT, 0xff)
  for (let n = 0; n < PACKETS_PER_SEGMENT; n++) {
    const at = n * PACKET
    const startsPes = n === 0 ? 0x40 : 0x00
    bytes[at] = 0x47
    bytes[at + 1] = startsPes | (VIDEO_PID >> 8)
    bytes[at + 2] = VIDEO_PID & 0xff
    bytes[at + 3] = 0x10 | (n & 0x0f) // payload only, continuity counter
  }
  Buffer.from([
    0x00,
    0x00,
    0x01,
    0xe0, // video stream
    0x00,
    0x00, // length: unbounded
    0x80,
    0x80, // PTS only
    0x05,
    ...ptsBytes(pts),
  ]).copy(bytes, 4)
  return bytes
}

/** Writes through a temp file and a rename, like ffmpeg's temp_file flag. */
function writeAtomically(path: string, contents: string | Buffer): void {
  writeFileSync(`${path}.tmp`, contents)
  renameSync(`${path}.tmp`, path)
}

export interface FakeHlsProducer {
  /** Segments written so far. */
  readonly segments: number
  /** Wall-clock time (epoch ms) of the first segment's start: media 0:00. */
  readonly startedAt: number
  /** The first segment's PTS (90 kHz). */
  readonly firstPts: number
  /**
   * Like ffmpeg restarted (append_list): the next segment starts a new run,
   * after an EXT-X-DISCONTINUITY, its PTS from `pts`.
   */
  restart(pts: number): void
  /** Ends the playlist (EXT-X-ENDLIST), like a stopped ffmpeg. */
  stop(): void
  /** Stops writing, its playlist never ended, like a crashed ffmpeg. */
  kill(): void
}

/**
 * Stands in for the stream engine's ffmpeg: in `dir` (a stream's
 * `<streams>/<folder>/hls/`), a growing EVENT playlist with
 * EXT-X-PROGRAM-DATE-TIME, a new segment every `segmentSeconds` covering the
 * time just passed, listed only once written.
 */
export function startFakeHlsProducer(
  dir: string,
  { segmentSeconds = 2, firstPts = 126_000 } = {},
): FakeHlsProducer {
  mkdirSync(dir, { recursive: true })
  const startedAt = Date.now()
  const entries: string[] = []
  let segments = 0
  let nextPts = firstPts
  let restarted = false
  let ended = false

  const writePlaylist = () =>
    writeAtomically(
      join(dir, 'index.m3u8'),
      [
        '#EXTM3U',
        '#EXT-X-VERSION:3',
        `#EXT-X-TARGETDURATION:${Math.ceil(segmentSeconds)}`,
        '#EXT-X-MEDIA-SEQUENCE:0',
        '#EXT-X-PLAYLIST-TYPE:EVENT',
        ...entries,
        ...(ended ? ['#EXT-X-ENDLIST'] : []),
        '',
      ].join('\n'),
    )

  const writeSegment = () => {
    const name = `segment_${String(segments).padStart(5, '0')}.ts`
    const start = startedAt + segments * segmentSeconds * 1000
    writeAtomically(join(dir, name), mpegTsSegment(nextPts))
    entries.push(
      ...(restarted ? ['#EXT-X-DISCONTINUITY'] : []),
      `#EXT-X-PROGRAM-DATE-TIME:${new Date(start).toISOString()}`,
      `#EXTINF:${segmentSeconds.toFixed(6)},`,
      name,
    )
    segments++
    nextPts += segmentSeconds * 90_000
    restarted = false
    writePlaylist()
  }

  writePlaylist()
  const timer = setInterval(writeSegment, segmentSeconds * 1000)
  return {
    get segments() {
      return segments
    },
    startedAt,
    firstPts,
    restart(pts) {
      nextPts = pts
      restarted = true
    },
    stop() {
      clearInterval(timer)
      ended = true
      writePlaylist()
    },
    kill() {
      clearInterval(timer)
    },
  }
}
