import type { RecordingPlan } from './types'
import { compactList } from '../compactList'
import { USB_CHANNELS } from '../usbChannels'

/** Why some inputs won't be recorded: the sound card carries fewer channels, sends carry mixes, the rest are taken. */
export function missingWhy(
  carried: number,
  carriedWhy: string | undefined,
  kept: RecordingPlan['kept'],
): string {
  const mixes = kept.filter(
    (k) => k.why.startsWith('the main') || k.why.startsWith('a mix'),
  )
  const reasons: string[] = []
  if (carried < USB_CHANNELS.xair && carriedWhy) reasons.push(carriedWhy)
  if (mixes.length) {
    const labels = [
      ...new Set(mixes.map((k) => k.label.replace(/ [LR]$/, ' L/R'))),
    ]
    reasons.push(
      `USB ${compactList(mixes.map((k) => k.usb))} ${mixes.length === 1 ? 'carries' : 'carry'} ${labels.join(', ')}, kept as ${mixes.length === 1 ? 'it is' : 'they are'}`,
    )
  }
  reasons.push(
    'every other USB send the computer records already carries an input',
  )
  return `${reasons.join('; ')}. To record them, put them on a USB send in X Air Edit (In/Out → USB Sends) or record fewer inputs (channels).`
}
