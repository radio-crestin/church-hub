import type { UsbSendCandidate } from '../types'

/** "USB 18: Ch 16 'Vox' (Ch 16 is named 'Vox'); USB 12: …" for asking the person. */
export function candidatesText(candidates: UsbSendCandidate[]): string {
  return candidates
    .map(
      (c) =>
        `USB ${c.usb}: ${c.carries}${c.why.length ? ` (${c.why.join('; ')})` : ''}`,
    )
    .join('; ')
}
