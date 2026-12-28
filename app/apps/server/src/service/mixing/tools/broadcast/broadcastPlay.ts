import { z } from 'zod'

import { timelineArg } from './cueSchema'
import { mixerArg } from './mixerArg'
import { trackIndex } from './recordingTracks'
import { requireRunning } from './requireRunning'
import { nodeOf } from '../../broadcast/config/nodeOf'
import { callBroadcast } from '../../broadcast/engine/callBroadcast'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'
import { getRecording } from '../../recordings/getRecording'
import { trackPath } from '../../recordings/recordingPaths'

const channelIndex = (name: string) => {
  const node = nodeOf(readBroadcast().config, name)
  if (node.node !== 'channel')
    throw new MixingInputError(`"${name}" is not a channel`)
  return node.index
}

export const broadcastPlayTool = defineTool({
  name: 'broadcast_play',
  description:
    "Plays a multitrack recording into the running broadcast mix in place of the console's inputs, to hear and tune the " +
    "mix on a past service: only the stream's mix hears it, never the hall. channels: the mix's channel name → the track " +
    '(its number or name) and a trim. timeline: which channels are open when (default: all, throughout). Stops at the ' +
    "end or with broadcast_play_stop; the console's inputs take over again.",
  input: z.object({
    mixer: mixerArg,
    recordingId: z.string().min(1),
    channels: z.record(
      z.string(),
      z.object({
        track: z.union([z.number().int().min(1), z.string().min(1)]),
        trimDb: z.number().min(-40).max(40).optional(),
      }),
    ),
    start: z.number().min(0).optional(),
    end: z.number().min(0).optional(),
    timeline: timelineArg.optional(),
  }),
  permission: 'mixing.control',
  run: (input) => {
    const mixerId = virtualMixerId(input.mixer)
    requireRunning(mixerId)
    const recording = getRecording(input.recordingId)
    const job = {
      name: recording.name,
      tracks: recording.tracks.map((track) => trackPath(recording, track)),
      channels: Object.entries(input.channels).map(
        ([name, { track, trimDb }]) => ({
          channel: channelIndex(name),
          track: trackIndex(recording, track),
          trimDb: trimDb ?? 0,
        }),
      ),
      start: input.start ?? 0,
      ...(input.end !== undefined && { end: input.end }),
      timeline: (input.timeline ?? []).map(({ at, open }) => ({
        at,
        open: open.map(channelIndex),
      })),
    }
    return callBroadcast('play', { job })
  },
})
