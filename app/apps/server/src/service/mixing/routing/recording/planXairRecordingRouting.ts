import { approvalsFor } from './approvalsFor'
import { approvedIds } from './approvedIds'
import { decideRecordingPrefs } from './decideRecordingPrefs'
import { inputsText } from './inputsText'
import { leftOut } from './leftOut'
import { planTracks } from './planTracks'
import { planXairRecording } from './planXairRecording'
import type {
  RecordingRoutingOptions,
  RecordingRoutingPlan,
} from './recordingRoutingTypes'
import { undecided } from './undecided'
import { MixingInputError } from '../../console/mixingErrors'
import type { RoutingSnapshot } from '../types'
import { USB_CHANNELS } from '../usbChannels'
import { usbRoutingReport } from '../usbRoutingReport'

/**
 * An X Air recording's routing: the sends as they are, with the changes decided before for this console made; with
 * routing "ask" undecided suggestions come back as needsRouting; "apply" makes `approve` (default the suggested
 * ones), "keep" none. The choice is remembered for the console unless `remember` is false or inputs were chosen.
 */
export function planXairRecordingRouting(
  before: RoutingSnapshot,
  consoleId: string,
  options: RecordingRoutingOptions,
): RecordingRoutingPlan {
  const { source, routing, chosen } = options
  const max = USB_CHANNELS.xair
  const bad = (chosen ?? []).filter(
    (c) => !Number.isInteger(c) || c < 1 || c > max,
  )
  if (bad.length) {
    throw new MixingInputError(
      `Inputs to record must be 1-${max} on an X Air (17-18: the aux ${source === 'sockets' ? 'in' : 'return'} L/R): ${bad.join(', ')}`,
    )
  }
  const carried = Math.min(options.carried, max)
  const plan = planXairRecording(before, consoleId, {
    carried,
    carriedWhy: options.carriedWhy,
    chosen,
    source,
  })
  if (routing === 'ask' && undecided(plan).length) {
    return {
      needsRouting: usbRoutingReport(before, consoleId, {
        source,
        carried,
        chosen,
        plan,
      }),
      before,
      tracks: [],
      changes: [],
      missing: null,
      notes: plan.notes,
    }
  }
  if (
    routing === 'keep' &&
    chosen?.length &&
    plan.proposals.some((p) => p.kind === 'add')
  ) {
    throw new MixingInputError(
      'The chosen inputs need the USB sends changed: call again with routing "apply" (or without channels)',
    )
  }
  const approved =
    routing === 'keep'
      ? new Set<string>()
      : routing === 'apply' && options.approve
        ? new Set(
            options.approve.filter((id) =>
              plan.proposals.some((p) => p.id === id),
            ),
          )
        : approvedIds(plan, routing === 'apply')
  // Inputs chosen for one recording are its own business; a choice about the console's sends is remembered.
  if (routing !== 'ask' && options.remember !== false && !chosen?.length) {
    const ids = plan.proposals.map((p) => p.id)
    decideRecordingPrefs(
      consoleId,
      approvalsFor(plan, approved),
      ids.filter((id) => !approved.has(id)),
    )
  }
  const left = leftOut(plan, approved)
  return {
    before,
    tracks: planTracks(plan, approved).map(
      ({ usb, input, channels, name }) => ({
        usb,
        input,
        channels,
        name,
      }),
    ),
    changes: plan.proposals
      .filter((p) => approved.has(p.id))
      .flatMap((p) => p.changes),
    missing: left.length
      ? {
          inputs: left,
          labels: inputsText(left, source),
          why:
            plan.missing?.why ??
            'their suggested USB sends were skipped (recording_settings)',
        }
      : null,
    notes: plan.notes,
  }
}
