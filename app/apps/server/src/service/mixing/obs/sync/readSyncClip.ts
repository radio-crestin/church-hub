import type { Grid } from './gridFor'
import { requireFfmpeg } from '../../../livestream/stream-engine/ffmpeg/requireFfmpeg'

export const AUDIO_RATE = 48_000
/** Brightness cells across and down one camera's tile. */
export const CELLS_X = 16
export const CELLS_Y = 9
const TIMEOUT_MS = 120_000

export interface SyncClip {
  /** Seconds on the clip's timeline, one per frame. */
  frameTimes: number[]
  frameMs: number
  /** Per camera tile: one brightness array (CELLS_X x CELLS_Y) per frame. */
  tiles: Float32Array[][]
  audio: Float32Array
  /** Where the audio starts on the clip's timeline, in seconds. */
  audioStart: number
}

/** Runs Church Hub's own FFmpeg (no ffprobe ships with it): raw output, and its log for the frame times. */
async function ffmpegRaw(
  args: string[],
): Promise<{ data: Uint8Array; log: string }> {
  const proc = Bun.spawn(
    [requireFfmpeg(), '-hide_banner', '-nostats', '-v', 'info', ...args],
    { stdin: 'ignore', stdout: 'pipe', stderr: 'pipe', timeout: TIMEOUT_MS },
  )
  const [data, log, code] = await Promise.all([
    new Response(proc.stdout).arrayBuffer(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  if (code !== 0) {
    const reason = log.trim().split('\n').slice(-2).join(' ')
    throw new Error(`FFmpeg could not read the test clip: ${reason}`)
  }
  return { data: new Uint8Array(data), log }
}

/** Each frame's time, from the showinfo filter's lines. */
const ptsTimes = (log: string) =>
  [...log.matchAll(/showinfo.*?pts_time:\s*(-?[\d.]+)/g)].map((m) =>
    Number(m[1]),
  )

function medianStep(times: number[]): number {
  const steps = times
    .slice(1)
    .map((t, i) => t - (times[i] ?? t))
    .filter((s) => s > 0)
    .sort((a, b) => a - b)
  return steps[steps.length >> 1] ?? 1 / 30
}

/**
 * Reads OBS's test clip: each camera's tile as a small grid of brightness
 * cells per frame, and the program audio, both on the clip's own timeline
 * (both reads shift it by the same start, so they line up).
 */
export async function readSyncClip(
  file: string,
  grid: Grid,
  cameras: number,
): Promise<SyncClip> {
  const width = grid.cols * CELLS_X
  const height = grid.rows * CELLS_Y
  const [video, sound] = await Promise.all([
    ffmpegRaw([
      '-i',
      file,
      '-map',
      '0:v:0',
      '-vf',
      `showinfo,scale=${width}:${height}:flags=area,format=gray`,
      '-fps_mode',
      'passthrough',
      '-f',
      'rawvideo',
      'pipe:1',
    ]),
    ffmpegRaw([
      '-i',
      file,
      '-map',
      '0:a:0',
      '-af',
      'ashowinfo',
      '-ac',
      '1',
      '-ar',
      String(AUDIO_RATE),
      '-f',
      'f32le',
      'pipe:1',
    ]).catch((error: unknown) => {
      throw new Error(
        `The OBS recording has no usable audio (is the mixer audio on the recording's track 1?): ${error instanceof Error ? error.message : String(error)}`,
      )
    }),
  ])
  const pixels = video.data
  const frameCount = Math.floor(pixels.length / (width * height))
  if (frameCount === 0) throw new Error('The OBS recording has no video.')
  const shown = ptsTimes(video.log)
  const step = medianStep(shown)
  const start = shown[0] ?? 0
  const frameTimes =
    shown.length >= frameCount
      ? shown.slice(0, frameCount)
      : Array.from({ length: frameCount }, (_, i) => start + i * step)

  const tiles: Float32Array[][] = Array.from({ length: cameras }, () => [])
  for (let f = 0; f < frameCount; f++) {
    const frame = pixels.subarray(f * width * height, (f + 1) * width * height)
    for (let cam = 0; cam < cameras; cam++) {
      const x0 = (cam % grid.cols) * CELLS_X
      const y0 = Math.floor(cam / grid.cols) * CELLS_Y
      const cells = new Float32Array(CELLS_X * CELLS_Y)
      for (let y = 0; y < CELLS_Y; y++) {
        for (let x = 0; x < CELLS_X; x++) {
          cells[y * CELLS_X + x] = frame[(y0 + y) * width + x0 + x] ?? 0
        }
      }
      tiles[cam]?.push(cells)
    }
  }
  const bytes = sound.data
  const audio = new Float32Array(
    bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + Math.floor(bytes.length / 4) * 4,
    ),
  )
  const audioStart = ptsTimes(sound.log)[0] ?? 0
  return { frameTimes, frameMs: step * 1000, tiles, audio, audioStart }
}
