import { listenFromTap } from './listenFromTap'
import { judgeInput, NO_TARGET_NOTE } from '../levels/judgeInput'
import { listenToInputs } from '../levels/listenToInputs'
import { PHONE_SPEAKER_NOTE, PHONE_VOLUME_NOTE } from '../levels/phoneLevels'
import type { InputCheck, InputSource } from '../levels/types'
import type { SignalPrompt } from '../sessions/types'

export interface ListenInput {
  /** Every channel to report, targets and references together. */
  channels: number[]
  /** The channel(s) the sound is meant for; one channel alone is its own target. */
  target?: number[]
  /** Listed only to compare: level and bleed, never a patching check. */
  reference?: number[]
  seconds: number
  source: InputSource
  /** Listen from a tap on a phone page instead of from now. */
  startOn?: {
    sessionId: string
    /** 1-based. */
    step?: number
    prompt: Omit<SignalPrompt, 'seconds'>
    waitSeconds: number
  }
}

/**
 * Listens to the input meters while something plays into the mics (a performer, the USB test signal, a phone) and
 * judges each channel. Only reads: it is fine during a service and next to a running recording.
 */
export async function listenInputs(input: ListenInput, abort?: AbortSignal) {
  const targets =
    input.target ?? (input.channels.length === 1 ? input.channels : [])
  const references =
    input.reference ?? input.channels.filter((c) => !targets.includes(c))
  const listed = [...new Set([...input.channels, ...targets, ...references])]
  const patchingChecked = targets.length > 0

  const listened = input.startOn
    ? await listenFromTap(
        {
          sessionId: input.startOn.sessionId,
          step: (input.startOn.step ?? 1) - 1,
          prompt: input.startOn.prompt,
          seconds: input.seconds,
          waitSeconds: input.startOn.waitSeconds,
        },
        abort,
      )
    : {
        levels: await listenToInputs(
          `input-listen:${crypto.randomUUID()}`,
          input.seconds * 1000,
          { signal: abort },
        ),
      }
  if ('cancelled' in listened) return listened

  const checks: InputCheck[] = listed.map((channel) =>
    judgeInput(
      listened.levels.find((l) => l.channel === channel) ?? {
        channel,
        peakDbfs: -90,
        averageDbfs: -90,
      },
      listened.levels,
      {
        source: input.source,
        role:
          references.includes(channel) && !targets.includes(channel)
            ? 'reference'
            : 'target',
        patchingChecked,
      },
    ),
  )
  return {
    checks,
    ...(targets.length > 0 && { target: targets }),
    ...(references.length > 0 && { reference: references }),
    ...(!patchingChecked && { patching: NO_TARGET_NOTE }),
    ...('tappedAtMs' in listened && {
      tappedAtMs: listened.tappedAtMs,
      startedAfterTapMs: listened.startedAfterTapMs,
    }),
    ...(input.source === 'phone' && {
      phoneSpeaker: PHONE_SPEAKER_NOTE,
      phoneVolume: PHONE_VOLUME_NOTE,
    }),
  }
}
