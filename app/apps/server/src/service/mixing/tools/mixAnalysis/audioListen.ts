import { z } from 'zod'

import { passingChanges } from '../../changes/passingChanges'
import {
  MixingConflictError,
  MixingInputError,
} from '../../console/mixingErrors'
import { mixingLogger } from '../../logger'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { rememberCapture } from '../../mixAnalysis/captures'
import { captureSources } from '../../mixAnalysis/listen/captureSources'
import { captureVirtual } from '../../mixAnalysis/listen/captureVirtual'
import { listeningTo } from '../../mixAnalysis/listen/listeningTo'
import { captureSolo } from '../../mixAnalysis/listen/solo/captureSolo'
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
  'solo',
] as const

const sourceArg = z.object({
  channel: z
    .number()
    .int()
    .min(1)
    .max(40)
    .optional()
    .describe('A channel on its own'),
  point: z
    .enum(['socket', 'input', 'pre-eq', 'post-eq', 'pre-fader', 'post-fader'])
    .optional()
    .describe(
      "Where on the channel: socket = as it comes in. Left out: after its processing, before the fader, or the nearest to it the console can give (the answer's words say which). A WING gives socket, pre-fader and post-fader",
    ),
  main: z.literal(true).optional().describe('The main mix: Main L and Main R'),
  bus: z.number().int().min(1).max(16).optional(),
  matrix: z.number().int().min(1).max(8).optional().describe('X32, WING'),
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
      'A channel, group, effects bus or "Master" of the virtual mixer that plays (list_mixers says which; only one plays at a time), by name (broadcast_get lists them); not beside the console\'s',
    ),
  solo: z
    .string()
    .min(1)
    .optional()
    .describe(
      'One strip through the console\'s solo bus, on its own in the call: "ch/05", "bus/01" (X32) or "bus/1" (X Air), "dca/2", "fxrtn/01" (X32) or "rtn/1" (X Air), "main/st" or "lr". `point` pre-fader (PFL) or post-fader (AFL); left out, as the console is set. For what the other sources can\'t give: a DCA\'s group, an effect\'s return, a channel named in `missing`',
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
    if (source.point && named[0] !== 'channel' && named[0] !== 'solo') {
      throw new MixingInputError('`point` goes with `channel` or `solo`.')
    }
    if (source.solo && sources.length > 1) {
      throw new MixingInputError(
        'The console has one solo bus: one `solo` per call, with no other source beside it. Listen to each in turn.',
      )
    }
    if (
      source.solo &&
      source.point &&
      !['pre-fader', 'post-fader'].includes(source.point)
    ) {
      throw new MixingInputError(
        'A solo is heard before its fader (pre-fader) or after it (post-fader).',
      )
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
    'It never touches an output or a fader: only what this computer gets over USB is set, for these seconds, and put back after. The hall and the stream hear no difference, so it is fine during a service. ' +
    "Only {solo} uses the console's one solo bus: whoever wears its headphones hears that strip for these seconds, then every solo is put back. While someone has something soloed or a service is live it is refused until the person agrees. solo_buses says whether the solo reaches this computer. " +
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
    personAgreed: z
      .boolean()
      .default(false)
      .describe(
        'With `solo` only: the person said yes to a solo now, while the headphones are in use or a service is live. Never without asking them',
      ),
  }),
  permission: 'mixing.control',
  review: true,
  run: async (
    { deviceId, sources, seconds, audioDevice, personAgreed },
    caller,
  ) => {
    checkDeviceId(deviceId)
    const virtual = checkSources(sources)
    const id = newCaptureId()
    const [{ solo, point }] = sources as [ListenSource]
    if (solo && caller.review) {
      throw new MixingConflictError(
        'The person approves each change in this session, and a solo is one: listen to the channel, bus or speaker without it.',
      )
    }
    const starting = (labels: string[]) =>
      conversationOf(caller.sessionId)?.post({
        id: `notice-listen-${id}`,
        kind: 'notice',
        text: '',
        key: solo ? 'listeningSolo' : 'listening',
        values: { seconds: String(seconds), what: labels.join(', ') },
      })
    if (virtual.length) starting(virtual)
    const { wants, routed, ...taken } = virtual.length
      ? {
          ...(await captureVirtual(id, virtual, seconds)),
          wants: [],
          routed: false,
        }
      : solo
        ? await passingChanges(() =>
            captureSolo(
              id,
              {
                strip: solo,
                mode: point ? (point === 'post-fader' ? 'afl' : 'pfl') : null,
                seconds,
                audioDevice,
                personAgreed,
              },
              {
                writer: writerOf(caller, null),
                userId: caller.userId,
                agent: caller.agent,
                permissions: caller.permissions,
                signal: caller.signal,
              },
              starting,
            ),
          )
        : await passingChanges(() =>
            captureSources(
              id,
              {
                sources,
                seconds,
                audioDevice,
                asRouted: caller.review === true,
              },
              writerOf(caller, null),
              caller.signal,
              starting,
            ),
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
      ...(solo && {
        soloed: `${solo}, for these seconds; the solos are back as they were.`,
      }),
      next: 'audio_analyze {captureId} for the numbers and to compare the tracks; audio_hear {captureId, track, question} to have one heard.',
    }
  },
})
