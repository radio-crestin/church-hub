import { join } from 'node:path'
import { z } from 'zod'

import { spanArg, timelineArg } from './cueSchema'
import { mixerArg } from './mixerArg'
import { trackIndex } from './recordingTracks'
import { broadcastConfigSchema } from './schemas'
import { broadcastDir } from '../../broadcast/broadcastDir'
import { callBroadcast } from '../../broadcast/engine/callBroadcast'
import {
  renderEnded,
  renderStarted,
  renderState,
} from '../../broadcast/render/renderState'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import type { BroadcastConfig } from '../../broadcast/types'
import { MixingConflictError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'
import { getRecording } from '../../recordings/getRecording'
import { trackPath } from '../../recordings/recordingPaths'
import type { Recording } from '../../recordings/types'
import { slugify } from '../../slugify'

/** Each channel's source becomes its track's place in the job (a channel with no track: past them, silent). */
function sourcedFromTracks(
  mix: BroadcastConfig,
  recording: Recording,
  chosen: Record<string, number | string>,
): BroadcastConfig {
  const silent = recording.tracks.length + 1
  const channels = mix.channels.map((channel) => {
    const wanted = chosen[channel.name]
    const index =
      wanted === undefined
        ? recording.tracks.findIndex((t) => t.index === channel.source)
        : trackIndex(recording, wanted)
    return { ...channel, source: index < 0 ? silent : index + 1 }
  })
  return { ...mix, channels }
}

export const broadcastRenderTool = defineTool({
  name: 'broadcast_render',
  description:
    'Runs the broadcast mix over a multitrack recording, offline and faster than real time, without touching the live ' +
    'mix: to try a setup on a past service before Sunday. Reports loudness per part (integrated, range, true peak), ' +
    "speech ratio and tone, each insert's meters over time, and writes excerpts as WAVs to listen to. A channel takes " +
    'the track of its USB source unless channelTracks names another. mix: another setup to try (default: the saved ' +
    'one). One render at a time; broadcast_render_status follows it.',
  input: z.object({
    mixer: mixerArg,
    recordingId: z.string().min(1),
    channelTracks: z
      .record(z.string(), z.union([z.number().int().min(1), z.string().min(1)]))
      .optional()
      .describe("Channel name → its track's number or name"),
    trackTrimsDb: z
      .array(z.number().min(-40).max(40))
      .optional()
      .describe(
        "Gain per track before the mix, in the recording's track order (to match today's gains)",
      ),
    timeline: timelineArg.min(1),
    parts: z.array(spanArg).optional(),
    excerpts: z.array(spanArg).optional(),
    start: z.number().min(0).optional(),
    end: z.number().min(0).optional(),
    mix: broadcastConfigSchema.optional(),
    detect: z
      .boolean()
      .optional()
      .describe('Run detection and profiles as live'),
    scene: z.string().optional().describe('The OBS scene the profiles see'),
  }),
  permission: 'mixing.control',
  run: (input) => {
    const mixerId = virtualMixerId(input.mixer)
    if (renderState().state === 'running') {
      throw new MixingConflictError(
        'A render is running: broadcast_render_status follows it',
      )
    }
    const recording = getRecording(input.recordingId)
    const mix = sourcedFromTracks(
      input.mix ?? readBroadcast(mixerId).config,
      recording,
      input.channelTracks ?? {},
    )
    const iso = new Date().toISOString().replace(/[:.]/g, '-')
    const dir = broadcastDir('renders', `${iso}-${slugify(recording.name)}`)
    const out = join(dir, 'master.wav')
    const job = {
      tracks: recording.tracks.map((track) => trackPath(recording, track)),
      trackTrimsDb: input.trackTrimsDb ?? [],
      mix,
      timeline: input.timeline,
      parts: input.parts ?? [],
      excerpts: input.excerpts ?? [],
      ...(input.start !== undefined && { start: input.start }),
      ...(input.end !== undefined && { end: input.end }),
      detect: input.detect ?? false,
      ...(input.scene && { scene: input.scene }),
    }
    // Started first: a short render's report can come before the call's answer.
    renderStarted(recording.id, out)
    return callBroadcast('render', { job, dir, out }).catch(
      (error: unknown) => {
        renderEnded(null, String(error))
        throw error
      },
    )
  },
})
