import { createHash } from 'node:crypto'
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  truncateSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

import { TEST_USER_HOME } from '../../playwright.config'

/** Where AI Mixing keeps its data under the test server's home, by system. */
const DATA =
  process.platform === 'win32'
    ? 'AppData/Roaming'
    : process.platform === 'darwin'
      ? 'Library/Application Support'
      : '.local/share'
const AI_MIXING_DATA = join(TEST_USER_HOME, DATA, 'ai-mixing')
/** Where they are in any server's home folder. */
export const AI_MIXING_IN_HOME = join(DATA, 'ai-mixing', 'recordings')
export const AI_MIXING_RECORDINGS = join(TEST_USER_HOME, AI_MIXING_IN_HOME)

export const removeAiMixingRecordings = () =>
  rmSync(AI_MIXING_DATA, { recursive: true, force: true })

const RATE = 48_000

/** `seconds` of a sine as mono 24-bit samples. */
export function tone(hz: number, seconds: number): Buffer {
  const samples = Math.round(RATE * seconds)
  const data = Buffer.alloc(samples * 3)
  for (let i = 0; i < samples; i++) {
    const value = 0.3 * Math.sin((2 * Math.PI * hz * i) / RATE)
    data.writeIntLE(Math.round(value * 0x7fffff), i * 3, 3)
  }
  return data
}

/** AI Mixing's WAV: a plain 44-byte header saying `declared` bytes of samples follow. */
function wavFile(data: Buffer, declared = data.length): Buffer {
  const h = Buffer.alloc(44)
  h.write('RIFF', 0, 'ascii')
  h.writeUInt32LE(Math.min(0xffffffff, 36 + declared), 4)
  h.write('WAVEfmt ', 8, 'ascii')
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20)
  h.writeUInt16LE(1, 22)
  h.writeUInt32LE(RATE, 24)
  h.writeUInt32LE(RATE * 3, 28)
  h.writeUInt16LE(3, 32)
  h.writeUInt16LE(24, 34)
  h.write('data', 36, 'ascii')
  h.writeUInt32LE(Math.min(0xffffffff, declared), 40)
  return Buffer.concat([h, data])
}

export interface MadeTrack {
  index: number
  name: string
  channel: number
  data: Buffer
  /** What its header says, when the take was cut off before it was brought up to date. */
  declared?: number
  /** Its file is gone. */
  lost?: boolean
  /** Its `data`, then grown to this many bytes with silence, taking no space on the disk. */
  silence?: number
}

export interface MadeRecording {
  id: string
  name: string
  createdAt: string
  tracks: MadeTrack[]
  notes?: object[]
  /** More of recording.json, over what is made here. */
  manifest?: object
}

/** A recording as AI Mixing leaves it: recording.json, notes.json and a WAV per track. Returns its folder. */
export function makeAiMixingRecording(
  recordings: string,
  { id, name, createdAt, tracks, notes = [], manifest = {} }: MadeRecording,
): string {
  const dir = join(recordings, id)
  mkdirSync(join(dir, 'tracks'), { recursive: true })
  const file = (t: MadeTrack) =>
    `tracks/${String(t.index).padStart(2, '0')} ${t.name}.wav`
  for (const track of tracks.filter((t) => !t.lost)) {
    const bytes = track.silence ?? track.data.length
    const path = join(dir, file(track))
    writeFileSync(path, wavFile(track.data, track.declared ?? bytes))
    if (track.silence) truncateSync(path, 44 + track.silence)
  }
  const lengthMs = Math.max(...tracks.map((t) => t.data.length / 3 / 48))
  writeFileSync(
    join(dir, 'recording.json'),
    JSON.stringify({
      id,
      name,
      createdAt,
      startedAt: createdAt,
      updatedAt: createdAt,
      status: 'done',
      device: { name: 'Main desk', mixerId: 'x32', mixerType: 'x32' },
      room: { id: 'r1', name: 'Main hall' },
      sampleRate: RATE,
      bitDepth: 24,
      durationMs: Math.round(lengthMs),
      audioInterface: 'X-USB',
      tracks: tracks.map((t) => ({
        index: t.index,
        input: `Ch ${t.index}`,
        channels: [t.channel],
        channel: t.channel,
        name: t.name,
        file: file(t),
      })),
      routing: { before: { kind: 'x32', readAt: createdAt, values: {} } },
      channelNames: Object.fromEntries(
        tracks.map((t) => [String(t.channel), t.name]),
      ),
      ...manifest,
    }),
  )
  writeFileSync(join(dir, 'notes.json'), JSON.stringify(notes))
  return dir
}

/** Every file under a folder with its size, time and content, to see that nothing in it was touched. */
export function folderPrint(folder: string): Record<string, string> {
  const files = readdirSync(folder, { recursive: true, withFileTypes: true })
  return Object.fromEntries(
    files
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .sort()
      .map((path) => {
        const { size, mtimeMs } = statSync(path)
        const hash = createHash('sha256').update(readFileSync(path))
        return [path, `${size} ${mtimeMs} ${hash.digest('hex')}`]
      }),
  )
}
