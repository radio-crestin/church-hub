import type { PlanBuilder } from './PlanBuilder'
import type { PlanText } from '../../planText/planText'
import { rawText } from '../../planText/rawText'
import { describeSendCarries } from '../../routing/describeSendCarries'
import { xairAddress } from '../../routing/xairAddresses'
import { xairNamesOf } from '../../routing/xairNamesOf'
import { xairPatchOf } from '../../routing/xairPatchOf'
import { xairSendCarries } from '../../routing/xairSendCarries'
import { xairSendOf } from '../../routing/xairSendOf'

/** Wants USB send `usb` at source `src`, said both ways in words through the patch ("In 14 → Ch 11" before, "Bus 1" after). */
export function xairSendSource(
  plan: PlanBuilder,
  usb: number,
  src: number,
  tap: string,
  purpose: PlanText,
): void {
  const snapshot = plan.snapshot
  const names = xairNamesOf(snapshot)
  const patch = xairPatchOf(snapshot)
  plan.want(xairAddress.sendSource(usb), src, purpose, true, {
    from: rawText(describeSendCarries(xairSendOf(snapshot, usb, patch), names)),
    value: rawText(
      describeSendCarries(xairSendCarries(src, tap, patch, snapshot), names),
    ),
  })
}
