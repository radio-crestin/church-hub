import type { UsbSendCandidate } from './usbSendCandidate'

/** "USB 18: Ch 16 'Vox' (in use); USB 12: Ch 11" for an agent to ask the person (the plan's needsChoice says why, in the person's language). */
export function usbSendCandidatesText(candidates: UsbSendCandidate[]): string {
  return candidates
    .map((c) => `USB ${c.usb}: ${c.carries}${c.rank === 4 ? ' (in use)' : ''}`)
    .join('; ')
}
