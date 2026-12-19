import { correctionSteps } from './correctionSteps'
import { gainStep } from './gainStep'
import type { CorrectionOptions } from './types'
import { MixingInputError } from '../../console/mixingErrors'
import { mixLabel } from '../../rooms/outputs/mixLabel'
import type { Room, Speaker } from '../../rooms/types'
import { mixPrefix } from '../mixPrefix'
import { outputKey } from '../outputKey'
import { requireConsole } from '../requireConsole'
import type {
  MeasurementResults,
  SpeakerCorrectionPlan,
  SpeakerSuggestions,
} from '../store/types'

/** A level difference smaller than this (dB) is left alone. */
const MIN_GAIN_DB = 0.5

/** The analysis's suggestions for a speaker, with a person's override in place of them field by field. */
function suggestionsFor(
  results: MeasurementResults,
  speakerId: string,
  override: CorrectionOptions['override'],
): SpeakerSuggestions | undefined {
  const suggested = results.speakers[speakerId]?.suggestions
  const own = override?.[speakerId]
  if (!own) return suggested
  const given = Object.fromEntries(
    Object.entries(own).filter(([, value]) => value !== undefined),
  )
  return { ...suggested, ...given }
}

const isMain = (s: Speaker) =>
  ['main-l', 'main-r', 'main-lr'].includes(s.output?.kind ?? '')

function selectedSpeakers(room: Room, ids: string[]): Speaker[] {
  return ids.map((id) => {
    const speaker = room.speakers.find((s) => s.id === id)
    if (!speaker?.output) {
      throw new MixingInputError(
        `Speaker ${id} has no output in room ${room.id} (room_set_speaker)`,
      )
    }
    return speaker
  })
}

/**
 * The corrections for each selected speaker's mix, from the analysis's
 * suggestions: one plan per mix (speakers sharing a mix share it). Main L
 * and R share one EQ, so with both selected `mainEqFrom` says whose EQ
 * goes on it, and their gain is left to the user. An alignment the analysis
 * doubted is shown, never written. The gain is the mix fader moved from
 * where it is now. A person's `override` replaces a speaker's suggestions
 * field by field.
 */
export async function planAllCorrections(
  room: Room,
  results: MeasurementResults,
  options: CorrectionOptions,
): Promise<SpeakerCorrectionPlan[]> {
  const ids = options.speakerIds ?? Object.keys(results.speakers)
  const selected = selectedSpeakers(room, ids)
  const mains = selected.filter(isMain)
  if (options.apply.eq && mains.length > 1 && !options.mainEqFrom) {
    throw new MixingInputError(
      `${mains.map((s) => s.id).join(' and ')} share the main EQ: pass mainEqFrom with the speaker whose EQ to use, or route each to its own bus`,
    )
  }
  const doubted = results.alignment?.unreliableBecause?.length
    ? results.alignment.unreliableBecause
    : null
  const planned = new Set<string>()
  const plans: SpeakerCorrectionPlan[] = []
  for (const speaker of selected) {
    const output = speaker.output as NonNullable<Speaker['output']>
    const key = outputKey(output)
    if (planned.has(key)) continue
    planned.add(key)
    const { consoleId, family } = requireConsole(output.deviceId)
    const suggestions = suggestionsFor(results, speaker.id, options.override)
    if (!suggestions) {
      throw new MixingInputError(
        `No suggestions for ${speaker.id} in this measurement`,
      )
    }
    const eqPrefix = mixPrefix(family, output)
    const useEq =
      options.apply.eq &&
      (!isMain(speaker) ||
        mains.length === 1 ||
        options.mainEqFrom === speaker.id)
    const delayMs = suggestions.delayMs ?? 0
    const useDelay = options.apply.delay && !(doubted && delayMs >= 0.05)
    const physical =
      options.physicalOutputs?.[speaker.id] ??
      (output.physical?.port === 'local' ? output.physical.number : undefined)
    const { steps, manual } = correctionSteps(
      family,
      eqPrefix,
      {
        ...(useEq && { peq: suggestions.peq ?? [] }),
        ...(useDelay && { delayMs }),
        ...(options.apply.polarity && {
          invertPolarity: suggestions.invertPolarity,
        }),
      },
      physical,
    )
    if (options.apply.delay && !useDelay) {
      manual.push(
        `Delay ${delayMs} ms not applied: the alignment is not reliable (${doubted?.join('; ')}).`,
      )
    }
    const gainDb = suggestions.gainDb ?? 0
    const sharedMain = isMain(speaker) && output.kind !== 'main-lr'
    if (options.apply.gain && Math.abs(gainDb) >= MIN_GAIN_DB) {
      if (sharedMain) {
        manual.push(
          `Gain ${gainDb > 0 ? '+' : ''}${gainDb.toFixed(1)} dB: left and right share the main fader; use the main balance or the amp.`,
        )
      } else {
        steps.push(await gainStep(eqPrefix, gainDb))
      }
    }
    const sharing = room.speakers.filter(
      (s) => s.id !== speaker.id && s.output && outputKey(s.output) === key,
    )
    if (sharing.length > 0) {
      manual.push(
        `${mixLabel(output)} also feeds ${sharing.map((s) => s.name).join(', ')}: this correction reaches them too.`,
      )
    }
    plans.push({ speakerId: speaker.id, consoleId, eqPrefix, steps, manual })
  }
  return plans
}
