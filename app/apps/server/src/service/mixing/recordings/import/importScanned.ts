import { mkdirSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'

import { clipChannel } from './clipChannel'
import { inPlaceFile } from './inPlaceFile'
import { runImport } from './runImport'
import { runningImports } from './runningImports'
import { sessionTimeline } from './sessionTimeline'
import type {
  ImportContext,
  ImportOptions,
  RenderClip,
  RenderTrack,
  ScannedSession,
} from './types'
import { MixingInputError } from '../../console/mixingErrors'
import { emitMixingEvent } from '../../mixingEvents'
import { listRecordings } from '../listRecordings'
import { newRecordingId, trackFileName } from '../recordingNames'
import { recordingDir } from '../recordingPaths'
import type { Recording, RecordingTrack } from '../types'
import { upsertRecording } from '../upsertRecording'

const IMPORTED_DEVICE = { consoleId: null, name: 'Imported', kind: null }

/** A recording id no recording has yet. */
function freeId(on: string, now: Date): string {
  const id = newRecordingId(on, now)
  let free = id
  for (let n = 2; listRecordings(free).length > 0; n++) free = `${id}_${n}`
  return free
}

/**
 * Starts importing a planned session with the user's changes as a new recording (status 'importing'), and returns
 * it at once; the tracks are written in the background. `several`: one of several takes imported under one name.
 */
export function importScanned(
  scanned: ScannedSession,
  options: ImportOptions,
  context: ImportContext,
  several = false,
): Recording {
  const { session, plan, outputs, infos, take } = scanned
  const sampleRate = options.sampleRate ?? plan.sampleRate
  const changes = new Map((options.tracks ?? []).map((t) => [t.key, t]))
  const unknown = [...changes.keys()].filter(
    (key) => !plan.tracks.some((t) => t.key === key),
  )
  if (unknown.length) {
    throw new MixingInputError(
      `No track ${unknown.join(', ')}: the tracks are ${plan.tracks.map((t) => t.key).join(', ')} (recording_import_scan).`,
    )
  }
  const chosen = plan.tracks
    .map((t, i) => {
      const change = changes.get(t.key)
      const channel = change?.channel === undefined ? t.channel : change.channel
      const include =
        change?.include ?? (change?.channel !== undefined ? true : t.include)
      return {
        plan: t,
        output: outputs[i] as ScannedSession['outputs'][number],
        channel,
        include,
      }
    })
    .filter((t) => t.include)
  if (chosen.length === 0)
    throw new MixingInputError('Choose at least one track to import.')
  const max = context.channels
  for (const t of chosen) {
    if (t.channel === null || t.channel < 1 || t.channel > max) {
      throw new MixingInputError(
        `"${t.plan.name}" needs a channel from 1 to ${max}.`,
      )
    }
  }

  // The timeline of the tracks imported; a file can be used in place only if it starts where they do.
  const { startAt, end } = sessionTimeline(session, [
    ...new Set(chosen.map((t) => t.output.track)),
  ])
  const usable = chosen.map((t) =>
    t.plan.sampleRate === sampleRate
      ? inPlaceFile(t.output, session, infos, startAt)
      : null,
  )

  const now = new Date()
  const id = freeId(
    `${`import_${session.name}`.slice(0, 32)}${take ? `_t${take.id}` : ''}`,
    now,
  )
  // A take is named after the session and its date ("Archive 2026-10-12"), also when several are imported under one name.
  const given = options.name?.trim()
  const name =
    take && (!given || several)
      ? `${given || session.name} ${take.date ? take.date.slice(0, 10) : take.label}`
      : given || session.name
  const dir = recordingDir(id)
  mkdirSync(join(dir, 'tracks'), { recursive: true })

  const tracks: RecordingTrack[] = chosen.map((t, i) => {
    const index = i + 1
    const channel = t.channel as number
    const inPlace = options.copy ? null : usable[i]
    const link = context.stage
      .get(channel)
      ?.find((label) => label.kind !== 'performer')
    const side =
      t.output.side === undefined ? '' : t.output.side === 0 ? ' L' : ' R'
    return {
      index,
      input: session.channelOrder
        ? `Ch ${t.output.track + 1}`
        : `Track ${t.output.track + 1}${side}`,
      channels: [channel],
      channel,
      name: t.plan.name,
      file: inPlace ?? trackFileName(index, t.plan.name),
      ...(link &&
        link.kind !== 'performer' && {
          link: { kind: link.kind, name: link.name },
        }),
    }
  })
  const at = now.toISOString()
  const recording: Recording = {
    id,
    name,
    status: 'importing',
    device: context.device ?? IMPORTED_DEVICE,
    room: context.room,
    sampleRate,
    bitDepth: 24,
    durationMs: Math.round(Math.max(0, end - startAt) * 1000),
    audioInterface: '',
    audioDeviceId: null,
    tracks,
    missing: null,
    routing: { before: null, changed: [] },
    channelNames: context.channelNames,
    listen: null,
    imported: {
      format: session.format,
      from: session.path,
      inPlace: tracks.filter((t) => isAbsolute(t.file)).length,
      copied: Boolean(options.copy),
      progress: 0,
    },
    error: null,
    // When the take was recorded, not when it was imported: the list dates it by the service.
    startedAt: take?.date ?? null,
    pausedAt: null,
    pausedMs: 0,
    droppedFrames: 0,
    createdAt: at,
    updatedAt: at,
    notes: [],
  }
  upsertRecording(recording)
  emitMixingEvent({ type: 'recordings' })

  const render: RenderTrack[] = []
  const copies: Array<{ from: string; to: string }> = []
  chosen.forEach((t, i) => {
    const track = tracks[i] as RecordingTrack
    if (isAbsolute(track.file)) return
    const out = join(dir, track.file)
    const file = usable[i]
    // A file used as it is, copied when asked to.
    if (file) {
      copies.push({ from: file, to: out })
      return
    }
    const clips: RenderClip[] = (
      session.tracks[t.output.track]?.clips ?? []
    ).flatMap((c) =>
      c.file && !c.muted && infos.has(c.file)
        ? [
            {
              file: c.file,
              start: c.start - startAt,
              length: c.length,
              offset: c.offset,
              rate: c.rate,
              gain: 10 ** (c.gainDb / 20),
              fadeIn: c.fadeIn,
              fadeOut: c.fadeOut,
              channel: clipChannel(t.output, session, c.channels),
            },
          ]
        : [],
    )
    render.push({ out, clips })
  })

  const abort = new AbortController()
  const done = runImport(recording, render, copies, abort.signal).finally(() =>
    runningImports.delete(id),
  )
  runningImports.set(id, { abort, done })
  return recording
}
