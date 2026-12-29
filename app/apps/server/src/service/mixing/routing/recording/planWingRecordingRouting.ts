import type {
  RecordingRoutingOptions,
  RecordingRoutingPlan,
} from './recordingRoutingTypes'
import { MixingInputError } from '../../console/mixingErrors'
import { channelsText } from '../../planText/channelsText'
import { text } from '../../planText/planText'
import { heldNotes } from '../heldNotes'
import { reservedAddresses } from '../reservedAddresses'
import type { RoutingSnapshot } from '../types'
import { PLAYBACK_CHANNELS, USB_CHANNELS } from '../usbChannels'
import { usbRoutingReport } from '../usbRoutingReport'
import { planWingSends } from '../wing/planWingSends'
import { wingAddress } from '../wing/wingRoutingAddresses'
import { wingSendCarries } from '../wing/wingSendCarries'
import { isWingMix } from '../wing/wingSource'

/**
 * A WING recording's routing: each channel's input on a USB send of its own, asked about first with routing "ask".
 * The tracks are the sends that carry a channel's input once the changes are made (or, kept, as it is).
 */
export function planWingRecordingRouting(
  before: RoutingSnapshot,
  consoleId: string,
  options: RecordingRoutingOptions,
): RecordingRoutingPlan {
  const { chosen, routing, source } = options
  const max = PLAYBACK_CHANNELS.wing
  const bad = (chosen ?? []).filter(
    (c) => !Number.isInteger(c) || c < 1 || c > max,
  )
  if (bad.length) {
    throw new MixingInputError(
      `Channels to record must be 1-${max} on a WING: ${bad.join(', ')}`,
    )
  }
  const carried = Math.min(options.carried, USB_CHANNELS.wing)
  const reserved = reservedAddresses(consoleId, before)
  const plan = planWingSends(before, new Set(reserved.keys()), carried, chosen)
  const notes = heldNotes(
    planWingSends(before, new Set(), carried, chosen).changes.map(
      (c) => c.address,
    ),
    reserved,
  )
  if (plan.changes.length && routing === 'ask') {
    return {
      needsRouting: usbRoutingReport(before, consoleId, {
        source,
        carried,
        chosen,
      }),
      before,
      tracks: [],
      changes: [],
      missing: null,
      notes,
    }
  }
  if (plan.changes.length && routing === 'keep' && chosen?.length) {
    throw new MixingInputError(
      'The chosen channels need the USB routing changed: call again with routing "apply" (or without channels)',
    )
  }
  const changes = routing === 'apply' ? plan.changes : []
  const after: RoutingSnapshot = {
    ...before,
    values: {
      ...before.values,
      ...Object.fromEntries(changes.map((c) => [c.address, c.value])),
    },
  }
  return {
    before,
    tracks: tracksOf(after, carried, chosen),
    changes,
    missing: plan.missing.length
      ? {
          inputs: plan.missing,
          labels: channelsText(plan.missing),
          why: options.carriedWhy ?? text('missing.allTaken'),
        }
      : null,
    notes,
  }
}

/** One track per send that carries a channel's input: named after the channel, a stereo input's two sides told apart. */
function tracksOf(
  snapshot: RoutingSnapshot,
  carried: number,
  chosen?: number[],
): RecordingRoutingPlan['tracks'] {
  const tracks = new Map<string, RecordingRoutingPlan['tracks'][number]>()
  for (let usb = 1; usb <= carried; usb++) {
    const { source, input, channels, side } = wingSendCarries(snapshot, usb)
    const wanted = !chosen?.length || channels.some((c) => chosen.includes(c))
    if (!source || isWingMix(source) || !channels.length || !wanted) continue
    if (tracks.has(input)) continue
    const named = channels
      .map((c) => snapshot.values[wingAddress.name(c)])
      .find((name) => name !== undefined && name !== '')
    const name = named === undefined ? input : String(named)
    tracks.set(input, {
      usb,
      input,
      channels,
      name: named !== undefined && side ? `${name} ${side}` : name,
    })
  }
  if (tracks.size === 0) {
    throw new MixingInputError(
      'No USB send of the WING carries a channel: call again with routing "apply" to route them',
    )
  }
  return [...tracks.values()]
}
