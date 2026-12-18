import type { RecordingPlan } from './types'
import { type PlanText, text } from '../../planText/planText'
import { compactList } from '../compactList'
import { USB_CHANNELS } from '../usbChannels'

const MIX_KEPT = new Set(['kept.main', 'kept.mix'])

/** Why some inputs won't be recorded: the sound card carries fewer channels, sends carry mixes, the rest are taken. */
export function missingWhy(
  carried: number,
  carriedWhy: PlanText | undefined,
  kept: RecordingPlan['kept'],
): PlanText {
  const mixes = kept.filter((k) => MIX_KEPT.has(k.why.key))
  const reasons: PlanText[] = []
  if (carried < USB_CHANNELS.xair && carriedWhy) reasons.push(carriedWhy)
  if (mixes.length) {
    const labels = [
      ...new Set(mixes.map((k) => k.label.replace(/ [LR]$/, ' L/R'))),
    ]
    reasons.push(
      text('missing.mixesKept', {
        count: mixes.length,
        usb: compactList(mixes.map((k) => k.usb)),
        labels: labels.join(', '),
      }),
    )
  }
  reasons.push(text('missing.allTaken'))
  return text('missing.xair', { reasons })
}
