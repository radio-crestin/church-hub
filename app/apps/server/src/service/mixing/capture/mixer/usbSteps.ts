import { pad2 } from './pad'
import type { MicInputStep } from './types'
import type { ConsoleKind } from '../../types'

/**
 * What puts the raw input on the USB channel the computer records. X32:
 * its card block of 8 carries the local inputs of the same numbers (AN,
 * before any channel processing). X Air: the USB send carries the input
 * socket (tap AIN, `src` = input - 1), whichever channel takes it.
 */
export function usbSteps(
  kind: ConsoleKind,
  input: number,
  usbChannel: number,
): MicInputStep[] {
  if (kind !== 'xair') {
    const first = Math.floor((input - 1) / 8) * 8 + 1
    const block = `${first}-${first + 7}`
    return [
      {
        address: `/config/routing/CARD/${block}`,
        value: `AN${block}`,
        purpose: `USB card outputs ${block} carry local inputs ${block}`,
      },
    ]
  }
  const usb = `/routing/usb/${pad2(usbChannel)}`
  return [
    {
      address: `${usb}/src`,
      value: input - 1,
      purpose: `USB ${usbChannel} carries In ${input}`,
    },
    {
      address: `${usb}/pos`,
      value: 'AIN',
      purpose: `USB ${usbChannel} taps the input socket (AIN)`,
    },
  ]
}
