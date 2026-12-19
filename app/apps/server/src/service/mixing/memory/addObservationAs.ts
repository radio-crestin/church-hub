import {
  type AddedObservation,
  addMemoryObservation,
  type NewObservation,
} from './addMemoryObservation'
import { markMemoryRead } from './markMemoryRead'
import { memoryChangedFor } from './memoryChangedFor'
import { rowAuthorOf } from './rowAuthorOf'
import type { MemorySource } from './types'
import type { ToolCaller } from '../mcp/types'

/**
 * Adds an observation as the caller. An agent's own write isn't news to it,
 * but a person's change before it still is (the notice stays until it reads).
 */
export function addObservationAs(
  caller: ToolCaller,
  source: MemorySource,
  observation: NewObservation,
): AddedObservation {
  const changedBefore = memoryChangedFor(caller, source.target)
  const added = addMemoryObservation(
    source.target,
    observation,
    rowAuthorOf(caller),
  )
  if (!changedBefore) markMemoryRead(caller, source)
  return added
}
