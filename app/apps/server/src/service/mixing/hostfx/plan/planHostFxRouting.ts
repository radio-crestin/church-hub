import { check } from './check'
import { conflictsWith } from './conflictsWith'
import { listenerConflicts } from './listenerConflicts'
import { nameReturns } from './nameReturns'
import { occupiedReturns } from './occupiedReturns'
import { PlanBuilder } from './PlanBuilder'
import { mixerLabel, NAME_LIMIT, slotIdFor } from './stripNames'
import { x32Insert } from './x32Insert'
import { x32Send } from './x32Send'
import { xairInsert } from './xairInsert'
import type { XairRouted } from './xairRouted'
import { xairSend } from './xairSend'
import { text } from '../../planText/planText'
import type { RoutingSnapshot } from '../../routing/types'
import { xairFxReturnOf } from '../../routing/xairFxReturnOf'
import type { HostFxPlan, HostFxRequest, PlanContext } from '../types'

/**
 * The console routing for a Host FX slot, planned on a routing snapshot
 * (nothing is written): what to change, what the audio engine reads and
 * writes, and what else moves.
 *
 * Send: a bus (or X Air FX send) → a USB send → the effect → a USB return →
 * an input channel (or the X Air aux or FX return), which mixes the effect
 * like any return. Insert: channel N's raw input → a USB send → the effect →
 * channel N plays it instead of its input, before its EQ and fader.
 *
 * X Air: each USB send picks its source and tap; each strip switches to its
 * USB return on its own. X32/M32: the card's outputs and the input channels
 * move in blocks of 8, so the engine copies the block's other channels
 * through (passthrough); a bus reaches the card through an output set (P16,
 * XLR or aux outputs) whose source is patched to it.
 */
export function planHostFxRouting(
  snapshot: RoutingSnapshot,
  request: HostFxRequest,
  slotId: string = slotIdFor(request.name),
  context: PlanContext = {},
): HostFxPlan {
  const label = mixerLabel(request.name)
  check(label.length > 0, 'Give the slot a name.')
  const plan = new PlanBuilder(snapshot)
  const others = context.otherSlots ?? []
  const routed: XairRouted =
    snapshot.kind === 'xair'
      ? request.kind === 'send'
        ? xairSend(plan, request, context)
        : xairInsert(plan, request, context)
      : {
          ...(request.kind === 'send'
            ? x32Send(plan, request, others)
            : x32Insert(plan, request, others)),
          occupied: [],
        }
  const { engine, returns, needsChoice, needsReturnChoice } = routed

  if (!needsChoice && !needsReturnChoice) {
    nameReturns(plan, snapshot.kind, returns, label, request.rename === true)
  }
  if (label !== request.name.trim()) {
    plan.notes.push(text('note.nameShortened', { limit: NAME_LIMIT, label }))
  }
  // An FX return whose own effect the slot replaces (fed by the same FX send) is the slot's to take: no question.
  const takenOver = (strip: number) =>
    xairFxReturnOf(strip) !== undefined &&
    xairFxReturnOf(strip) === request.fxSend
  const occupied =
    request.kind === 'send'
      ? [
          ...occupiedReturns(
            snapshot,
            returns.filter((r) => !takenOver(r)),
            label,
            context.links ?? [],
          ),
          ...routed.occupied,
        ]
      : routed.occupied

  return {
    slotId,
    kind: request.kind,
    mixerKind: snapshot.kind,
    name: request.name.trim(),
    label,
    changes: plan.changes,
    requires: plan.requires,
    engine,
    notes: plan.notes,
    warnings: plan.warnings,
    conflicts: [
      ...conflictsWith(plan.requires, engine, others),
      ...listenerConflicts(plan, engine, context),
      ...(routed.loops ?? []),
    ],
    occupied,
    ...(needsChoice && { needsChoice }),
    ...(needsReturnChoice && { needsReturnChoice }),
  }
}
