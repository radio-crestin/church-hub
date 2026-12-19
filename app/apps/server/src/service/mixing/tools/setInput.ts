import type { ToolWriter } from './types'
import { fieldChanges, writeChanges } from './writeFields'
import type { TrackedResult } from '../changes/types'
import { channelHeadamp } from '../console/channelHeadamp'
import { connectedSession } from '../console/consoleConnection'
import { MixingInputError } from '../console/mixingErrors'
import type { MixValue } from '../types'

export interface InputInput {
  channel: number
  /** The preamp's gain, dB, and its phantom power: of the input the channel takes. */
  gain?: number
  phantom?: boolean
  /** The channel's digital trim, dB (X32). */
  trim?: number
  /** Polarity. */
  invert?: boolean
  hpf?: { on?: boolean; f?: number; slope?: string }
  /** Time alignment, ms. */
  delay?: { on?: boolean; time?: number }
}

/** Gain staging and input conditioning: preamp gain, phantom, HPF, polarity, delay. AI Mixing: /mixing-input. */
export async function setInput(
  input: InputInput,
  writer: ToolWriter,
): Promise<TrackedResult> {
  const target = { kind: 'channel' as const, number: input.channel }
  const changes: MixValue[] = fieldChanges(target, {
    'preamp/trim': input.trim,
    'preamp/invert': input.invert,
    'preamp/hpon': input.hpf?.on,
    'preamp/hpf': input.hpf?.f,
    'preamp/hpslope': input.hpf?.slope,
    'delay/on': input.delay?.on,
    'delay/time': input.delay?.time,
  })
  if (input.gain !== undefined || input.phantom !== undefined) {
    const headamp = await channelHeadamp(connectedSession(), input.channel)
    if (headamp === null) {
      throw new MixingInputError(`Channel ${input.channel} takes no preamp`)
    }
    changes.push(
      ...fieldChanges(
        { kind: 'headamp', number: headamp },
        { gain: input.gain, phantom: input.phantom },
      ),
    )
  }
  return writeChanges(changes, writer)
}
