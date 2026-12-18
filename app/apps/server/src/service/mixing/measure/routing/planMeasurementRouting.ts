import { checkOutputMaster } from './checkOutputMaster'
import { checkStimulusChannel } from './checkStimulusChannel'
import { feedSteps } from './feedSteps'
import { mergeSteps } from './mergeSteps'
import { mixProcessingSteps } from './mixProcessingSteps'
import { otherSpeakerMutes } from './otherSpeakerMutes'
import { readFeeders } from './readFeeders'
import { readLinkedPairs } from './readLinkedPairs'
import { stimulusSteps } from './stimulusSteps'
import type { RoutingInput, RoutingPlan } from './types'
import { pad2 } from '../../capture/mixer/pad'
import { consoleLayout } from '../../console/consoleLayout'
import { MixingInputError } from '../../console/mixingErrors'
import { readMixValues } from '../../console/readMixValues'
import type { MixerOutputRef, Room, Speaker } from '../../rooms/types'
import { mixPrefix } from '../mixPrefix'
import type { MeasureConsole } from '../requireConsole'
import { stripLabel } from '../stripLabel'

/** Strips feeding the mix muted without asking; more need the user's yes (`muteOtherSources`). */
export const MUTE_WITHOUT_ASKING = 3

/** X Air: the USB return the channel plays (`config/rtnsrc` U01-U18), what the computer plays on. */
async function playbackChannel(kind: MeasureConsole['kind'], channel: number) {
  if (kind !== 'xair') return null
  const [source] = await readMixValues([
    {
      target: { kind: 'console' },
      param: `/ch/${pad2(channel)}/config/rtnsrc`,
    },
  ])
  return Number(String(source).slice(1))
}

/** The measured mix, or both buses of a linked pair. */
function measuredMixes(
  on: MeasureConsole,
  output: MixerOutputRef,
  pair?: string,
) {
  const odd = pair ? Number(pair.split('-')[0]) : undefined
  return odd === undefined
    ? [mixPrefix(on.family, output)]
    : [odd, odd + 1].map((n) =>
        mixPrefix(on.family, { kind: 'bus', number: n }),
      )
}

/**
 * What a measurement writes so that only the speaker under test plays: the
 * stimulus channel taken over and fed to its mix alone (stimulusSteps,
 * feedSteps), the mix's processing out of the path, the strips feeding the
 * mix and the other speakers' mixes muted. Reads the console; writes nothing.
 */
export async function planMeasurementRouting(
  room: Room,
  speaker: Speaker,
  on: MeasureConsole,
  input: RoutingInput,
): Promise<RoutingPlan> {
  const output = speaker.output as MixerOutputRef
  const { kind } = on
  const channel = input.stimulusChannel
  await checkStimulusChannel(kind, channel, input.micChannel)
  const odds = Array.from(
    { length: consoleLayout(kind).counts.bus / 2 },
    (_, i) => i * 2 + 1,
  )
  const linked = await readLinkedPairs(kind, 'bus', odds)
  const ch = `/ch/${pad2(channel)}`
  const feed = feedSteps(kind, ch, output, linked)
  const mixes = measuredMixes(on, output, feed.routing.linkedPair)
  const warnings = await checkOutputMaster(mixPrefix(on.family, output))
  const processing = await mixProcessingSteps(kind, mixes, input.kind)
  const buses = feed.routing.linkedPair
    ? feed.routing.linkedPair.split('-').map(Number)
    : feed.routing.bus
      ? [feed.routing.bus]
      : []
  const exclude = new Set([
    ch,
    ...(input.micChannel ? [`/ch/${pad2(input.micChannel)}`] : []),
  ])
  const feeders = await readFeeders(kind, output, buses, exclude)
  if (feeders.length > MUTE_WITHOUT_ASKING && !input.muteOtherSources) {
    throw new MixingInputError(
      `${feeders.length} strips feed the measured mix and would play into the measurement: ${feeders.map((f) => f.label).join(', ')}. Muting more than ${MUTE_WITHOUT_ASKING} needs the user's yes: ask, then measure again with muteOtherSources (they are unmuted after), or mute them yourself.`,
    )
  }
  const others = otherSpeakerMutes(
    room,
    speaker,
    on.family,
    on.consoleId,
    mixes,
  )
  return {
    steps: mergeSteps([
      ...stimulusSteps(kind, channel),
      ...feed.steps,
      ...processing.steps,
      ...feeders.map((f) => ({
        address: `${f.prefix}/mix/on`,
        value: false,
        purpose: `${f.label} muted while measuring: it feeds the measured mix`,
      })),
      ...others,
    ]),
    stimulus: {
      strip: `Ch ${channel}`,
      playbackChannel: await playbackChannel(kind, channel),
    },
    routing: feed.routing,
    muted: [
      ...feeders.map((f) => f.label),
      ...others.map((s) => stripLabel(s.address.replace(/\/mix\/on$/, ''))),
    ],
    notes: feed.notes,
    warnings: [...warnings, ...processing.warnings],
  }
}
