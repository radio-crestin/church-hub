import { x32OutputLabel } from './x32OutputLabel'
import { X32_TAP_OF } from './x32TapOf'
import { check } from '../../hostfx/plan/check'
import { conflictsWith } from '../../hostfx/plan/conflictsWith'
import type { PlanBuilder } from '../../hostfx/plan/PlanBuilder'
import {
  type CardSourcesPlan,
  x32SourcesToCard,
} from '../../hostfx/plan/x32SourcesToCard'
import type { CardSource } from '../../hostfx/plan/x32SourceToCard'
import type { SlotClaim } from '../../hostfx/types'
import { type PlanText, text } from '../../planText/planText'
import type { RoutingSnapshot } from '../../routing/types'
import type { TapAt } from '../types'

/** X32 output sources 26-57 are channels 1-32's direct outs. */
const DIRECT_OUT = 25
/** A capture plays nothing back into the console: only what it requires can clash. */
const NO_ENGINE = { inputs: [], outputs: [], passthrough: [] }
const SOURCE = /^\/outputs\/(main|aux|p16)\/\d\d\/src$/

export interface TapsPlan extends CardSourcesPlan {
  /** What another holder needs set differently: the capture is refused. */
  conflicts: PlanText[]
}

/**
 * Each channel onto the X32 card at a tap point, on the routing as it is now: an output (P16, aux or XLR) on a card
 * block, its source the channel's direct out and its tap `at` (x32SourcesToCard: a free output first, else one
 * borrowed with a warning). An output that already fed someone the channel at another tap is said too. Nothing is
 * written; every value it changes must be known, so the capture's end can put it back.
 */
export function planX32Taps(
  snapshot: RoutingSnapshot,
  channels: number[],
  at: TapAt,
  others: SlotClaim[],
): TapsPlan {
  for (const channel of channels) {
    check(
      Number.isInteger(channel) && channel >= 1 && channel <= 32,
      `Ch ${channel}: an X32 output takes channels 1-32 at a tap point.`,
    )
  }
  const tap = X32_TAP_OF[at]
  const undoBy = text('undo.endCapture')
  const setTap = (step: PlanBuilder, { source, label: what }: CardSource) => {
    const address = Object.keys(step.requires).find(
      (a) => SOURCE.test(a) && Number(step.requires[a]) === source,
    ) as string
    const pos = address.replace(/\/src$/, '/pos')
    const before = step.value(pos)
    check(
      before !== undefined,
      `The console didn't say ${pos}, so the capture couldn't put it back: try again.`,
    )
    const output = x32OutputLabel(address)
    const changed = step.want(
      pos,
      tap,
      text('purpose.outputTap', { output, what, tap }),
    )
    if (changed && Number(step.value(address)) === source) {
      step.warnings.push(
        text('warning.outputTapMoved', {
          output,
          what,
          before: String(before),
          tap,
          undoBy,
        }),
      )
    }
  }
  const plan = x32SourcesToCard(
    snapshot,
    channels.map((n) => ({
      source: DIRECT_OUT + n,
      label: text('label.ch', { n }),
    })),
    undefined,
    others,
    undoBy,
    setTap,
  )
  const unknown = plan.changes.find((c) => c.from === null)
  check(
    unknown === undefined,
    `The console didn't say ${unknown?.address}, so the capture couldn't put it back: try again.`,
  )
  return {
    ...plan,
    conflicts: conflictsWith(plan.requires, NO_ENGINE, others),
  }
}
