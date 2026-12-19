import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { capturedStages } from './capturedStages'
import { readChannelValues } from './readChannelValues'
import { simulateChanges } from './simulateChanges'
import { type ChangesSource, simulationChanges } from './simulationChanges'
import { MixingInputError } from '../../console/mixingErrors'
import { mixingLogger } from '../../logger'
import { acousticsRequest } from '../../measure/acoustics/acousticsRequest'
import { currentConsole } from '../../recordings/currentConsole'
import { analysisTracks } from '../analysisTracks'
import { captureDir } from '../capturePaths'
import { rememberCapture } from '../captures'
import { newCaptureId } from '../newCaptureId'
import { pruneCaptures } from '../pruneCaptures'
import type { Capture, TapPoint } from '../types'

export interface SimulateInput extends ChangesSource {
  captureId?: string
  recordingId?: string
  track: number
  /** Where the track was taken, when its source doesn't say (an imported recording). */
  point?: TapPoint
  /** Seconds into the source's window, and how long (at most MAX_SECONDS). */
  startS?: number
  seconds?: number
}

export const MAX_SECONDS = 30
const RENDER_TIMEOUT_MS = 60_000

/**
 * A channel's track as `changes` (or a proposal's) would make it, without touching any console: its values now
 * with the changes over them become ops (simulateChanges), the audio process renders them on the track
 * (`acoustics.render`), and the result is kept as a capture of its own (`simulated`), for audio_analyze and
 * audio_spectrogram as any other.
 */
export async function simulateAudio(
  input: SimulateInput,
  signal?: AbortSignal,
) {
  const source = analysisTracks(input)
  const track = source.tracks.find((t) => t.track === input.track)
  if (!track) {
    throw new MixingInputError(
      `No track ${input.track} (tracks ${source.tracks.map((t) => t.track).join(', ')}).`,
    )
  }
  if (track.channel === undefined) {
    throw new MixingInputError(
      `Track ${track.track} (${track.label}) carries no console channel: a simulation renders one channel's track.`,
    )
  }
  const { tap: _tap, ...sourceTrack } = track
  const point =
    track.point === 'unknown' ? (input.point ?? 'unknown') : track.point
  const through = capturedStages(point)
  const { session, key } = currentConsole()
  const asked = simulationChanges(session.address.kind, key, input)
  const values = await readChannelValues(track.channel)
  const simulation = simulateChanges({
    channel: track.channel,
    point,
    ...values,
    changes: asked.changes,
  })
  const notSimulated = [...asked.notSimulated, ...simulation.notSimulated]
  if (simulation.heard === 0) {
    throw new MixingInputError(
      `Nothing in these changes can be heard on channel ${track.channel}'s track: ${notSimulated.join(' ')}`,
    )
  }
  const fromS = input.startS ?? 0
  const durationS = Math.min(
    input.seconds ?? MAX_SECONDS,
    MAX_SECONDS,
    source.durationS === undefined ? MAX_SECONDS : source.durationS - fromS,
  )
  if (!(durationS > 0)) {
    throw new MixingInputError('startS is past the end of the capture.')
  }
  signal?.throwIfAborted()
  const id = newCaptureId()
  mkdirSync(captureDir(id), { recursive: true })
  const out = join(captureDir(id), 'simulated.wav')
  const rendered = await acousticsRequest<{
    frames: number
    sampleRate: number
  }>(
    'render',
    {
      path: track.path,
      startS: (source.startS ?? 0) + fromS,
      durationS,
      out,
      format: 'float32',
      ops: simulation.ops,
    },
    RENDER_TIMEOUT_MS,
  )
  const capture: Capture = {
    id,
    source: 'simulated',
    simulatedFrom: {
      ...(input.captureId
        ? { captureId: input.captureId }
        : { recordingId: input.recordingId }),
      track: track.track,
      ...(input.proposalId && { proposalId: input.proposalId }),
    },
    consoleKey: key,
    sampleRate: rendered.sampleRate,
    startS: 0,
    durationS: rendered.frames / rendered.sampleRate,
    tracks: [
      {
        ...sourceTrack,
        track: 1,
        label: `${track.label} (simulated)`,
        // the fader is only ever its change: the after stays at the capture's side of it
        point: through < 7 ? 'pre-fader' : 'post-fader',
        path: out,
      },
    ],
    missing: [],
    warnings: [],
    createdAt: new Date().toISOString(),
  }
  rememberCapture(capture)
  pruneCaptures()
  mixingLogger.info('Simulated a change on a capture track', {
    id,
    channel: track.channel,
    ops: simulation.ops.length,
    notSimulated: notSimulated.length,
  })
  return {
    captureId: id,
    channel: track.channel,
    from: point,
    durationS: capture.durationS,
    applied: simulation.applied,
    notSimulated,
    next: 'audio_analyze {captureId} (and the source track, to compare) for the numbers; audio_spectrogram {captureId, track: 1} to look at it; audio_hear to listen.',
  }
}
