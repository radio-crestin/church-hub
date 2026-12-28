import type { SourceRecording } from './types'
import { type PlanText, text } from '../../planText/planText'
import { rawText } from '../../planText/rawText'
import { readRooms } from '../../rooms/readRooms'
import { defaultRecordingName, trackFileName } from '../recordingNames'
import type { Recording } from '../types'

/** AI Mixing's name for a console's kind, as Church Hub says it. */
const KINDS: Record<string, string> = {
  x32: 'x32',
  xair: 'xair',
  demo: 'practice',
}

/** Why it ends early, when it does: AI Mixing's own words, or that it stopped before it was done. */
function interruption({
  status,
  error,
}: SourceRecording['manifest']): PlanText | null {
  if (status === 'done') return null
  return error
    ? text('aiMixingRecordings.interruptedWhy', { why: rawText(error) })
    : text('aiMixingRecordings.interrupted')
}

/** AI Mixing's recording as one of Church Hub's, being copied: its date, names, channels and routing as they were. */
export function toNewRecording(source: SourceRecording): Recording {
  const { manifest, tracks } = source
  const createdAt = new Date(manifest.createdAt ?? Date.now())
  const room = readRooms().find((r) => r.name === manifest.room?.name)
  const [first] = tracks
  if (!first) throw new Error(`"${source.id}" has no sound to bring`)
  return {
    id: source.id,
    name: manifest.name.trim() || defaultRecordingName(createdAt),
    status: 'importing',
    device: {
      consoleId: null,
      name: manifest.device.name,
      kind: KINDS[manifest.device.mixerType] ?? null,
    },
    room: room ? { id: room.id, name: room.name } : null,
    sampleRate: first.wav.sampleRate,
    bitDepth: first.wav.bitDepth,
    durationMs: source.durationMs,
    audioInterface: manifest.audioInterface,
    audioDeviceId: null,
    tracks: tracks.map(({ index, input, channel, channels, name, link }) => ({
      index,
      input,
      channels: channels ?? (channel ? [channel] : []),
      channel: channel ?? channels?.[0] ?? index,
      name: name || input,
      file: trackFileName(index, name || input),
      ...(link && { link }),
    })),
    missing: manifest.missing
      ? {
          inputs: manifest.missing.inputs,
          labels: rawText(manifest.missing.labels),
          why: rawText(manifest.missing.why),
        }
      : null,
    routing: {
      before: manifest.routing.before,
      changed: manifest.routing.changed.map(({ from, purpose, ...change }) => ({
        ...change,
        ...(from != null && { from }),
        purpose: rawText(purpose),
      })),
    },
    channelNames: manifest.channelNames,
    imported: {
      format: 'aiMixing',
      from: source.dir,
      inPlace: 0,
      copied: true,
      progress: 0,
      missing: source.missing,
      silent: false,
    },
    listen: manifest.listen
      ? {
          target: {
            ...manifest.listen.target,
            number: manifest.listen.target.number ?? null,
          },
          soloSettings: manifest.listen.soloSettings.join(', '),
          loop: manifest.listen.loop,
          named: true,
        }
      : null,
    // Said once its sound is here: while it is copied, the row shows how far it is.
    error: interruption(manifest),
    startedAt: manifest.startedAt ?? createdAt.toISOString(),
    pausedAt: null,
    pausedMs: manifest.pausedMs,
    droppedFrames: 0,
    createdAt: createdAt.toISOString(),
    updatedAt: new Date().toISOString(),
    notes: [],
  }
}
