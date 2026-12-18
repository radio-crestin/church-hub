import type { MissingInputs } from './types'
import { MixingInputError } from '../../console/mixingErrors'
import { channelsText } from '../../planText/channelsText'
import { type PlanText, text } from '../../planText/planText'
import { blockChannels } from '../blockChannels'
import { blockOf } from '../blockOf'
import { compactList } from '../compactList'
import { USB_CHANNELS } from '../usbChannels'

/**
 * Which X32 inputs a recording gets from a sound card that records `carried` channels: input N on USB N up to what
 * it carries, or the `chosen` inputs, by whole blocks of 8, on the first card channels (`sends`).
 */
export function x32RecordedInputs(
  carried: number,
  carriedWhy?: PlanText,
  chosen?: number[],
): {
  inputs: number[]
  sends?: number[]
  missing: MissingInputs | null
} {
  const usb = USB_CHANNELS.x32
  const count = Math.min(usb, carried)
  const why = carriedWhy ?? text('missing.cardRecords', { count })
  const range = (from: number, to: number) =>
    Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i)
  if (!chosen?.length) {
    const left = range(count + 1, usb)
    return {
      inputs: range(1, count),
      missing: left.length
        ? { inputs: left, labels: channelsText(left), why }
        : null,
    }
  }
  const wanted = [...new Set(chosen)].sort((a, b) => a - b)
  const bad = wanted.filter((c) => !Number.isInteger(c) || c < 1 || c > usb)
  if (bad.length) {
    throw new MixingInputError(
      `Inputs to record must be 1-${usb} on an X32: ${bad.join(', ')}`,
    )
  }
  const inputs = [...new Set(wanted.map(blockOf))].flatMap(blockChannels)
  if (inputs.length > count) {
    const blocks = Math.floor(count / 8)
    throw new MixingInputError(
      `The sound card records ${count} USB channels, so at most ${blocks} block${blocks === 1 ? '' : 's'} of 8 inputs at once (the X32 routes its card in blocks of 8): ${compactList(wanted)} don't fit.`,
    )
  }
  return { inputs, sends: inputs, missing: null }
}
