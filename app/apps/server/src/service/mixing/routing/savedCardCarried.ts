import type { RoutingKind } from './types'
import { USB_CHANNELS } from './usbChannels'
import { getConsoleAudioDevice } from '../recordings/consoleAudioDevices'

/** How many USB channels the sound card saved for a console records (all of them when none is saved), and why fewer. */
export function savedCardCarried(
  consoleId: string,
  kind: RoutingKind,
): { carried: number; carriedWhy?: string; audioInterface?: string } {
  const card = getConsoleAudioDevice(consoleId)
  const usb = USB_CHANNELS[kind]
  const carried = Math.min(card?.channels ?? usb, usb)
  return {
    carried,
    ...(card &&
      carried < usb && {
        carriedWhy: `${card.name} records ${carried} of the console's ${usb} USB channels`,
      }),
    ...(card && { audioInterface: card.name }),
  }
}
