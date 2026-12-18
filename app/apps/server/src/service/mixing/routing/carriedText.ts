import type { UsbSendCandidate } from './usbSendCandidate'
import { type PlanText, text } from '../planText/planText'

/** "USB 12 carried In 14 → Ch 11 'Vox' (Ch 11 is named Vox)": what a send held before a plan took it. */
export function carriedText(c: UsbSendCandidate): PlanText {
  const { usb, carries } = c
  return c.why.length
    ? text('label.usbCarriedWhy', { usb, carries, why: c.why })
    : text('label.usbCarried', { usb, carries })
}
