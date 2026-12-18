import type { RoutingKind } from './types'
import { USB_CHANNELS } from './usbChannels'
import { type PlanText, text } from '../planText/planText'
import { getConsoleAudioDevice } from '../recordings/consoleAudioDevices'

/** How many USB channels the sound card saved for a console records (all of them when none is saved), and why fewer. */
export function savedCardCarried(
  consoleId: string,
  kind: RoutingKind,
): { carried: number; carriedWhy?: PlanText; audioInterface?: string } {
  const card = getConsoleAudioDevice(consoleId)
  const usb = USB_CHANNELS[kind]
  const carried = Math.min(card?.channels ?? usb, usb)
  return {
    carried,
    ...(card &&
      carried < usb && {
        carriedWhy: text('card.records', { card: card.name, carried, usb }),
      }),
    ...(card && { audioInterface: card.name }),
  }
}
