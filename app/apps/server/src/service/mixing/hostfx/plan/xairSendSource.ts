import type { PlanBuilder } from './PlanBuilder'
import { describeSendCarries } from '../usb/describeSendCarries'
import { xairNamesOf } from '../usb/xairNamesOf'
import { xairPatchOf } from '../usb/xairPatchOf'
import { xairSendAddress } from '../usb/xairSendAddress'
import { xairSendCarries } from '../usb/xairSendCarries'
import { xairSendOf } from '../usb/xairSendOf'

/** Wants USB send `usb` at source `src`, said both ways in words through the patch ("In 14 → Ch 11" before, "Bus 1" after). */
export function xairSendSource(
  plan: PlanBuilder,
  usb: number,
  src: number,
  tap: string,
  purpose: string,
): void {
  const snapshot = plan.snapshot
  const names = xairNamesOf(snapshot)
  const patch = xairPatchOf(snapshot)
  plan.want(xairSendAddress(snapshot, usb), src, purpose, true, {
    from: describeSendCarries(xairSendOf(snapshot, usb, patch), names),
    value: describeSendCarries(xairSendCarries(src, tap, patch, snapshot), names),
  })
}
