import { hearOnCard } from './hearOnCard'
import { requireCardInput } from './requireCardInput'
import { listenToInputs } from '../../signal/levels/listenToInputs'
import {
  type SimulatedPhone,
  simulatedLevels,
} from '../../signal/levels/simulatedLevels'
import type { ChannelLevels } from '../../signal/levels/types'
import { listenFromTap } from '../../signal/listen/listenFromTap'
import { endPrompt } from '../../signal/sessions/endPrompt'
import type { TapStart } from '../../signal/sessions/types'
import { untilTime } from '../../signal/sessions/untilTime'
import { waitForTap } from '../../signal/sessions/waitForTap'
import type { CaptureSetup } from '../types'

export interface HearOptions {
  seconds: number
  /** A dry run: the mic reads this level, no console or sound card needed. */
  simulate?: Pick<SimulatedPhone, 'levelDbfs' | 'noiseFloorDbfs'>
  /** Hear from a tap on a phone page instead of from now. */
  startOn?: TapStart
  abort?: AbortSignal
}

export type Heard =
  | {
      /** Every channel heard: the console's inputs, or the card's mic input alone. */
      levels: ChannelLevels[]
      tappedAtMs?: number
      /** How late the window started after the tap and its countdown (ms). */
      startedAfterTapMs?: number
    }
  | { cancelled: string }

/**
 * Hears a setup's mic for `seconds`: on the console's input meters (mixer
 * route) or recorded through the computer's sound card (interface route),
 * from now or from a tap on the phone page. On the console the window is
 * cut from the meters around the tap (listenFromTap); a sound card starts
 * recording once the countdown after the tap is over.
 */
export async function hearMic(
  setup: CaptureSetup,
  channel: number,
  options: HearOptions,
): Promise<Heard> {
  const { seconds, simulate, startOn, abort } = options
  const tapInput = startOn && {
    sessionId: startOn.sessionId,
    step: (startOn.step ?? 1) - 1,
    prompt: startOn.prompt,
    seconds,
    waitSeconds: startOn.waitSeconds,
  }
  if (setup.route === 'mixer' && !simulate && tapInput) {
    return listenFromTap(tapInput, abort)
  }
  const card =
    setup.route === 'usb-interface' && !simulate
      ? await requireCardInput(setup)
      : null
  const tap = tapInput ? await waitForTap(tapInput, abort) : undefined
  if (tap && 'cancelled' in tap) return tap
  if (tap) await untilTime(tap.startMs, abort)
  if (abort?.aborted) return { cancelled: 'Cancelled.' }
  const startedAfterTapMs = tap && Math.max(0, Date.now() - tap.startMs)
  const levels = simulate
    ? await simulatedLevels(channel, simulate, seconds, 0, undefined, abort)
    : card
      ? [await hearOnCard(card, channel, seconds)]
      : await listenToInputs(
          `capture-level-${crypto.randomUUID()}`,
          seconds * 1000,
          {
            signal: abort,
          },
        )
  if (tapInput) endPrompt(tapInput.sessionId, 'listenDone')
  return {
    levels,
    ...(tap && { tappedAtMs: tap.tappedAtMs, startedAfterTapMs }),
  }
}
