import type { ToolWriter } from './types'
import { fieldChanges, writeChanges } from './writeFields'
import type { TrackedResult } from '../changes/types'
import { connectedSession } from '../console/consoleConnection'
import { consoleModelOf } from '../console-setup/planner/modelLimits'
import { insertSlotField } from '../console-setup/planner/stripPaths'
import type { MixValue, StripTarget } from '../types'

export interface FxInput {
  /** The effects rack slot: X32 1-8, X Air 1-4. */
  number?: number
  /** The effect, as the console names it (HALL, PLAT, DLY…). */
  type?: string
  /** Its parameters by number (1-based), as the console's 0-100 % scale or value; an X Air choice also by its word ("1/4": applyMix writes its index, fxChoiceWire). */
  params?: Record<number, number | string>
  /** A strip's insert: which slot, before or after the EQ, on. */
  insert?: { target: StripTarget; on?: boolean; sel?: string; pos?: string }
}

/** An effect in the rack, and a strip's insert. AI Mixing: /mixing-fx. */
export function setFx(
  input: FxInput,
  writer: ToolWriter,
): Promise<TrackedResult> {
  const changes: MixValue[] = []
  if (input.number !== undefined) {
    const par = Object.fromEntries(
      Object.entries(input.params ?? {}).map(([n, value]) => [
        `par/${String(n).padStart(2, '0')}`,
        value,
      ]),
    )
    changes.push(
      ...fieldChanges(
        { kind: 'fx', number: input.number },
        { type: input.type, ...par },
      ),
    )
  }
  if (input.insert) {
    const { target, on, sel, pos } = input.insert
    changes.push(
      ...fieldChanges(target, {
        'insert/on': on,
        [insertSlotField(consoleModelOf(connectedSession().address.kind))]: sel,
        'insert/pos': pos,
      }),
    )
  }
  return writeChanges(changes, writer)
}
