import { alreadyOnUsb } from './alreadyOnUsb'
import { checkMix } from './checkMix'
import { mixKeyOf } from './mixKeyOf'
import { mixLabel } from './mixLabel'
import { mixLabelText } from './mixLabelText'
import { mixSources } from './mixSources'
import { planWingMonitor } from './planWingMonitor'
import { planXairMonitor } from './planXairMonitor'
import { FAMILY_NAMES } from '../../family/familyNames'
import { check } from '../../hostfx/plan/check'
import { conflictsWith } from '../../hostfx/plan/conflictsWith'
import { x32SourcesToCard } from '../../hostfx/plan/x32SourcesToCard'
import type { PlanContext } from '../../hostfx/types'
import { text } from '../../planText/planText'
import { usbText } from '../../planText/usbText'
import type { RoutingSnapshot } from '../../routing/types'
import { USB_CHANNELS } from '../../routing/usbChannels'
import type { MixRef, MonitorPlan } from '../types'

/** A monitor plays nothing back into the console: only what it requires can clash. */
const ENGINE = { inputs: [], outputs: [], passthrough: [] }

export interface MonitorPlanOptions {
  /** The first USB send to use; chosen when omitted (Main R goes on the next one). */
  usbSend?: number
  /** The bus's name on the console, for the label. */
  busName?: string
  /** Host FX slots and the other monitors, as claims: never broken, their sends never taken. */
  context?: PlanContext
}

/**
 * Which USB sends carry the mix and what to change for it, on a routing
 * snapshot: nothing when the mix is on USB already. X Air: a send's source
 * is the bus or Main L/R, post-fader. WING: the same, in stereo. X32: the mix reaches the card through
 * an output patched to it, on a card block carrying that output set.
 */
export function planMonitorRouting(
  snapshot: RoutingSnapshot,
  mix: MixRef,
  options: MonitorPlanOptions = {},
): MonitorPlan {
  const kind = snapshot.kind
  checkMix(kind, mix)
  const sources = mixSources(kind, mix)
  const context = options.context ?? {}
  const others = context.otherSlots ?? []
  const { usbSend } = options
  if (usbSend !== undefined) {
    const last = usbSend + sources.length - 1
    check(
      Number.isInteger(usbSend) && usbSend >= 1 && last <= USB_CHANNELS[kind],
      `${FAMILY_NAMES[kind]} USB sends are 1-${USB_CHANNELS[kind]}${sources.length > 1 ? ` (${kind === 'wing' ? 'the right side' : 'Main R'} goes on the next one)` : ''}.`,
    )
  }
  const base = {
    mix,
    mixKey: mixKeyOf(mix),
    mixerKind: kind,
    label: mixLabel(mix, options.busName),
    held: false,
  }
  const found = alreadyOnUsb(snapshot, sources)
  if (found && (usbSend === undefined || found.usbChannels[0] === usbSend)) {
    return {
      ...base,
      usbChannels: found.usbChannels,
      changes: [],
      requires: found.requires,
      warnings: [],
      notes: [
        text('note.monitorOnUsb', {
          what: mixLabelText(mix, options.busName),
          usb: usbText(found.usbChannels),
        }),
      ],
      conflicts: conflictsWith(found.requires, ENGINE, others),
    }
  }
  const planned =
    kind === 'xair'
      ? planXairMonitor(snapshot, sources, usbSend, context)
      : kind === 'wing'
        ? planWingMonitor(snapshot, sources, usbSend, context)
        : x32SourcesToCard(
            snapshot,
            sources,
            usbSend,
            others,
            text('undo.releaseMonitor'),
          )
  return {
    ...base,
    ...planned,
    conflicts: conflictsWith(planned.requires, ENGINE, others),
  }
}
