import { modelParams } from './modelParams'
import type { ToolWriter } from './types'
import { fieldChanges, writeChanges } from './writeFields'
import type { TrackedResult } from '../changes/types'
import { connectedSession } from '../console/consoleConnection'
import { type InsertInput, insertFields } from '../console/insertFields'
import type { MixValue, StripTarget } from '../types'

export interface FxInput {
  /** The effects rack slot: X32 1-8, X Air 1-4, WING 1-16. */
  number?: number
  /** The effect, as the console names it (HALL, PLAT, DLY…). */
  type?: string
  /** Its parameters by number (1-based), as the console's 0-100 % scale or value; a choice also by its word. */
  params?: Record<string, number | string>
  /** A strip's insert: which slot, before or after the EQ, on. */
  insert?: InsertInput & { target: StripTarget }
}

/** An effect in the rack, and a strip's insert. AI Mixing: /mixing-fx. */
export function setFx(
  input: FxInput,
  writer: ToolWriter,
): Promise<TrackedResult> {
  const changes: MixValue[] = []
  if (input.number !== undefined) {
    changes.push(
      ...fieldChanges(
        { kind: 'fx', number: input.number },
        { type: input.type, ...modelParams(input.params) },
      ),
    )
  }
  if (input.insert) {
    const { target, ...insert } = input.insert
    changes.push(
      ...fieldChanges(
        target,
        insertFields(connectedSession().address.kind, insert),
      ),
    )
  }
  return writeChanges(changes, writer)
}
