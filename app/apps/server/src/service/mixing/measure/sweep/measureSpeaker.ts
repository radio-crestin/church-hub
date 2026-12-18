import { captureSpeaker } from './captureSpeaker'
import type { LevelChoice, SweepRig } from './types'
import { MixingInputError } from '../../console/mixingErrors'
import { rawText } from '../../planText/rawText'
import type { Speaker } from '../../rooms/types'
import type { MixWriter } from '../../tools/types'
import { restoreMeasurementRouting } from '../routing/restoreMeasurementRouting'
import { startMeasurementRouting } from '../routing/startMeasurementRouting'

interface MeasureSpeakerInput {
  roomId: string
  speaker: Speaker
  micPositionId: string
  dir: string
  kind: 'sweep' | 'verification'
  /** The console channel that plays the stimulus, and (X32) the computer output it is routed from. */
  stimulus: { channel?: number; playbackChannel?: number }
  micChannel?: number
  muteOtherSources: boolean
  /** The rig without its output: the routing says which one plays. */
  rig: Omit<SweepRig, 'output'>
  sweep: { f1: number; f2: number }
  level: LevelChoice
}

/**
 * Measures one speaker: the console routed so only it plays the stimulus
 * (one change set), its sweep captured, and the routing put back whatever
 * happened. A speaker on an audio interface output plays there, nothing on
 * the console changing.
 */
export async function measureSpeaker(
  input: MeasureSpeakerInput,
  writer: MixWriter,
) {
  const route = await startMeasurementRouting(
    {
      roomId: input.roomId,
      speakerId: input.speaker.id,
      // requireStimulus gave it for a speaker on the console; an interface output reads none.
      stimulusChannel: input.stimulus.channel ?? 0,
      kind: input.kind,
      ...(input.micChannel !== undefined && { micChannel: input.micChannel }),
      muteOtherSources: input.muteOtherSources,
    },
    writer,
  )
  try {
    const output =
      'stimulus' in route
        ? (route.stimulus.playbackChannel ?? input.stimulus.playbackChannel)
        : route.playbackChannel
    if (!output) {
      throw new MixingInputError(
        `${input.speaker.name}'s interface output has no number: set it with room_set_speaker`,
      )
    }
    const { record, playedDbfs } = await captureSpeaker(
      { ...input.rig, output },
      input.dir,
      { speakerId: input.speaker.id, micPositionId: input.micPositionId },
      input.sweep,
      input.level,
    )
    if (!('stimulus' in route)) return { record, playedDbfs, route }
    return {
      record: {
        ...record,
        stimulus: {
          strip: route.stimulus.strip,
          plays: `computer output ${output}`,
        },
        routing: route.routing,
        ...(route.notes.length > 0 && { routingNotes: route.notes }),
        warnings: [...record.warnings, ...route.warnings],
        warningTexts: [
          ...(record.warningTexts ?? []),
          ...route.warnings.map(rawText),
        ],
      },
      playedDbfs,
      route,
    }
  } finally {
    if (route.groupId) {
      await restoreMeasurementRouting(route.groupId, {
        force: false,
        userId: writer.userId ?? null,
        agent: writer.agent ?? null,
      })
    }
  }
}
