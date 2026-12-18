import type {
  RecordingRoutingOptions,
  RecordingRoutingPlan,
} from './recordingRoutingTypes'
import { x32RecordedInputs } from './x32RecordedInputs'
import { readMixState } from '../../console/consoleConnection'
import { MixingInputError } from '../../console/mixingErrors'
import { heldNotes } from '../heldNotes'
import { planMultitrackSends } from '../planMultitrackSends'
import { reservedAddresses } from '../reservedAddresses'
import type { RoutingSnapshot } from '../types'
import { usbRoutingReport } from '../usbRoutingReport'
import { usbSendCarries } from '../usbSendCarries'

/**
 * An X32 (or practice mixer) recording's routing: each input on its own card channel (the chosen ones by blocks of
 * 8 on the first), asked about first with routing "ask". The tracks say what each card channel carries once the
 * changes are made (or, kept, as it is).
 */
export function planX32RecordingRouting(
  before: RoutingSnapshot,
  consoleId: string,
  options: RecordingRoutingOptions,
): RecordingRoutingPlan {
  const recorded = x32RecordedInputs(
    options.carried,
    options.carriedWhy,
    options.chosen,
  )
  const reserved = reservedAddresses(consoleId, before)
  const changes = planMultitrackSends(
    before,
    new Set(reserved.keys()),
    recorded.sends,
  )
  const held = heldNotes(
    planMultitrackSends(before, new Set(), recorded.sends).map(
      (c) => c.address,
    ),
    reserved,
  )
  if (changes.length && options.routing === 'ask') {
    return {
      needsRouting: usbRoutingReport(before, consoleId, {
        source: options.source,
        carried: options.carried,
        chosen: recorded.sends,
      }),
      before,
      tracks: [],
      changes: [],
      missing: null,
      notes: held,
    }
  }
  if (changes.length && options.routing === 'keep' && recorded.sends) {
    throw new MixingInputError(
      'The chosen inputs need the USB routing changed: call again with routing "apply" (or without channels)',
    )
  }
  const made = options.routing === 'apply' ? changes : []
  const after: RoutingSnapshot = {
    ...before,
    values: {
      ...before.values,
      ...Object.fromEntries(made.map((c) => [c.address, c.value])),
    },
  }
  const names = new Map(readMixState().channels.map((c) => [c.number, c.name]))
  const tracks = recorded.inputs.map((_, i) => {
    const usb = i + 1
    const { input, channels } = usbSendCarries(after, usb)
    const first = channels[0]
    return {
      usb,
      input,
      channels,
      name: (first !== undefined && names.get(first)) || input,
    }
  })
  return {
    before,
    tracks,
    changes: made,
    missing: recorded.missing,
    notes: held,
  }
}
