import { z } from 'zod'

import { MixingInputError } from '../../console/mixingErrors'
import { mixingLogger } from '../../logger'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { rememberCapture } from '../../mixAnalysis/captures'
import { captureSources } from '../../mixAnalysis/listen/captureSources'
import { captureVirtual } from '../../mixAnalysis/listen/captureVirtual'
import { listeningTo } from '../../mixAnalysis/listen/listeningTo'
import type { ListenSource } from '../../mixAnalysis/listen/types'
import { newCaptureId } from '../../mixAnalysis/newCaptureId'
import { pruneCaptures } from '../../mixAnalysis/pruneCaptures'
import { currentConsole } from '../../recordings/currentConsole'
import { conversationOf } from '../../terminals/chat/conversationOf'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

const KINDS = [
  'channel',
  'main',
  'bus',
  'matrix',
  'output',
  'speaker',
  'virtual',
] as const

const sourceArg = z.object({
  channel: z
    .number()
    .int()
    .min(1)
    .max(32)
    .optional()
    .describe('A channel on its own'),
  point: z
    .enum(['socket', 'input', 'pre-eq', 'post-eq', 'pre-fader', 'post-fader'])
    .optional()
    .describe(
      "Where on the channel: socket = as it comes in. Left out: after its processing, before the fader, or the nearest to it the console can give (the answer's words say which)",
    ),
  main: z.literal(true).optional().describe('The main mix: Main L and Main R'),
  bus: z.number().int().min(1).max(16).optional(),
  matrix: z.number().int().min(1).max(6).optional().describe('X32'),
  output: z
    .object({
      port: z.enum(['local', 'aux', 'p16', 'main']),
      number: z.number().int().min(1).max(16),
    })
    .optional()
    .describe('A socket of the console, as room_list_outputs names it'),
  speaker: z
    .string()
    .min(1)
    .optional()
    .describe('A speaker of the room by name: what the mixer sends it'),
  virtual: z
    .string()
    .min(1)
    .optional()
    .describe(
      'The virtual mixer\'s channel, group, effects bus or "Master", by name (broadcast_get lists them); not beside the console\'s',
    ),
})

/** Exactly one thing per source, and the console's apart from the virtual mixer's. */
function checkSources(sources: ListenSource[]): string[] {
  for (const source of sources) {
    const named = KINDS.filter((kind) => source[kind] !== undefined)
    if (named.length !== 1) {
      throw new MixingInputError(
        `Each source names one thing (${KINDS.join(', ')}): this one names ${named.join(' and ') || 'none'}.`,
      )
    }
    if (source.point && named[0] !== 'channel') {
      throw new MixingInputError('`point` goes with `channel`.')
    }
  }
  const virtual = sources.flatMap((s) => s.virtual ?? [])
  if (virtual.length > 0 && virtual.length < sources.length) {
    throw new MixingInputError(
      "The virtual mixer and the console are listened to apart: one call for each, then compare the two captures' numbers.",
    )
  }
  return virtual
}

export const audioListenTool = defineTool({
  name: 'audio_listen',
  description:
    'Listen to one channel on its own, or to what the mixer sends to the main, a bus, a matrix, an output or a speaker: each source comes back as a track of its own, several at the same moment to compare them. The first choice whenever you want to hear or measure something; it sets itself up, so ask the person nothing. ' +
    'It never uses the solo, the headphones, an output or a fader: only what this computer gets over USB is set, for these seconds, and put back after. The hall, the stream and the operator hear no difference, so it is fine during a service. ' +
    "`listeningTo` says in plain words what each track is: tell the person that, in their language. `missing` says what the console can't give on its own now, and why: say so, and never pass off another sound as the one asked for. " +
    'While a recording runs it reads that recording and sets nothing. A recording or playback someone starts ends it early. ' +
    'Then audio_analyze {captureId} for numbers and to compare tracks, audio_hear {captureId, track, question} to have one heard.',
  input: z.object({
    deviceId: deviceIdArg,
    sources: z.array(sourceArg).min(1).max(8),
    seconds: z.number().min(1).max(60).default(10),
    audioDevice: z
      .string()
      .optional()
      .describe(
        "The computer's audio device the console's USB comes in on (osc_list_audio_devices); found by itself when left out",
      ),
  }),
  permission: 'mixing.control',
  review: true,
  run: async ({ deviceId, sources, seconds, audioDevice }, caller) => {
    checkDeviceId(deviceId)
    const virtual = checkSources(sources)
    const id = newCaptureId()
    const starting = (labels: string[]) =>
      conversationOf(caller.sessionId)?.post({
        id: `notice-listen-${id}`,
        kind: 'notice',
        text: '',
        key: 'listening',
        values: { seconds: String(seconds), what: labels.join(', ') },
      })
    if (virtual.length) starting(virtual)
    const { wants, routed, ...taken } = virtual.length
      ? {
          ...(await captureVirtual(id, virtual, seconds)),
          wants: [],
          routed: false,
        }
      : await captureSources(
          id,
          { sources, seconds, audioDevice, asRouted: caller.review === true },
          writerOf(caller, null),
          caller.signal,
          starting,
        )
    rememberCapture({
      ...taken,
      id,
      consoleKey: currentConsole().key,
      createdAt: new Date().toISOString(),
    })
    pruneCaptures()
    mixingLogger.info('An agent listened', {
      id,
      tracks: taken.tracks.map((t) => t.label),
      seconds: taken.durationS,
      routed,
    })
    return {
      captureId: id,
      seconds: taken.durationS,
      from: taken.source,
      listeningTo: taken.tracks.map((track, i) => ({
        track: track.track,
        what: listeningTo(track, wants[i]),
        ...(track.usb > 0 && { usb: track.usb }),
        point: track.point,
      })),
      missing: taken.missing,
      warnings: taken.warnings,
      setForThis: routed
        ? 'Some of what this computer gets over USB, put back now.'
        : 'Nothing.',
      next: 'audio_analyze {captureId} for the numbers and to compare the tracks; audio_hear {captureId, track, question} to have one heard.',
    }
  },
})
