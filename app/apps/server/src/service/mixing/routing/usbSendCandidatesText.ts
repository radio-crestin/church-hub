import type { UsbSendCandidate } from './usbSendCandidate'

/** "USB 18: Ch 16 'Vox' (Ch 16 is named 'Vox'); USB 12: …" for asking the person. */
export function usbSendCandidatesText(candidates: UsbSendCandidate[]): string {
  return candidates
    .map(
      (c) =>
        `USB ${c.usb}: ${c.carries}${c.why.length ? ` (${c.why.join('; ')})` : ''}`,
    )
    .join('; ')
}
