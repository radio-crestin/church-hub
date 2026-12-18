import { pad2, pad3 } from './pad'
import { stripSteps } from './stripSteps'
import type { MicInputPlan } from './types'
import { usbSteps } from './usbSteps'
import { consoleLayout } from '../../console/consoleLayout'
import { MixingInputError } from '../../console/mixingErrors'
import type { CaptureMixerInput } from '../types'

/** X Air: USB sends 1-18. */
const XAIR_USB_SENDS = 18

function checkRange(what: string, n: number, max: number): void {
  if (!Number.isInteger(n) || n < 1 || n > max) {
    throw new MixingInputError(`${what} must be 1-${max} on this console`)
  }
}

/**
 * The values that make a console input a measurement-mic input: phantom
 * and preamp gain, the channel labelled and its processing off, kept out of
 * the PA, and the raw input on a known USB channel. X32: channel = input =
 * USB channel. X Air: the setup's channel and USB send, the input's own
 * number by default; the channel is pointed at the input.
 */
export function planMicInput(mixer: CaptureMixerInput): MicInputPlan {
  const { kind, input } = mixer
  const xair = kind === 'xair'
  const channels = consoleLayout(kind).counts.channel
  checkRange('The input', input, channels)
  const channel = xair ? (mixer.channel ?? input) : input
  const usbChannel = xair ? (mixer.usbChannel ?? input) : input
  checkRange('The channel', channel, channels)
  if (xair) checkRange('The USB channel', usbChannel, XAIR_USB_SENDS)
  const headamp = xair
    ? `/headamp/${pad2(input)}`
    : `/headamp/${pad3(input - 1)}`
  const ch = `/ch/${pad2(channel)}`
  const notes = xair
    ? []
    : [
        'X32 routes the USB card in blocks of 8: this changes what the computer records on all 8 USB channels of that block.',
        'The USB card must be in a USB mode with enough channels (Setup › Card).',
      ]
  return {
    input,
    channel,
    usbChannel,
    steps: [
      {
        address: `${headamp}/phantom`,
        value: mixer.phantom,
        purpose: 'phantom power',
      },
      {
        address: `${headamp}/gain`,
        value: mixer.gainDb,
        purpose: 'preamp gain',
      },
      ...(xair
        ? [
            {
              address: `${ch}/config/insrc`,
              value: `In${pad2(input)}`,
              purpose: `Ch ${channel} takes In ${input}`,
            },
          ]
        : []),
      {
        address: `${ch}/config/name`,
        value: 'MEAS MIC',
        purpose: 'label the channel',
      },
      ...stripSteps(kind, channel),
      ...usbSteps(kind, input, usbChannel),
    ],
    notes,
  }
}
