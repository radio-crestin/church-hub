import { applyTracked } from './applyTracked'
import { mixValueKey } from './mixValueKey'
import { MixingInputError } from '../console/mixingErrors'
import { resolveMixValue } from '../console/resolveMixValue'
import type {
  MixDiffEntry,
  RestoreResult,
  SceneSetup,
} from '../scenes/types'
import type { MixWriter } from '../tools/types'
import type { ConsoleKind, MixValue } from '../types'

export interface WriteDiffInput {
  kind: ConsoleKind
  /** What to write: each entry's `after`, setup ones tagged. */
  entries: MixDiffEntry[]
  /** Writes the setup too (routing, +48V, the console's settings), which is otherwise held. */
  withSetup?: boolean
  dryRun?: boolean
  /** The reason it is logged with (`restore:<name>`, `moment:<at>`). */
  reason: string
  writer: MixWriter
  /** Scene nodes the console didn't answer for: left as they are, so the write is partial. */
  unread?: string[]
}

/** How many setup parameters of each kind were left as they are. */
function countHeld(held: SceneSetup[]): RestoreResult['held'] {
  const counts = new Map<SceneSetup, number>()
  for (const setup of held) counts.set(setup, (counts.get(setup) ?? 0) + 1)
  return [...counts].map(([setup, count]) => ({ setup, count }))
}

/**
 * A value the console can take as it is, with the key it is logged by (its
 * parameter's one name); fields it can't take (read-only, confirm-only)
 * are left alone.
 */
function writable(
  kind: ConsoleKind,
  entry: MixDiffEntry,
): { value: MixValue; key: string } | null {
  if (entry.after === null) return null
  const value = { target: entry.target, param: entry.param, value: entry.after }
  try {
    const { change } = resolveMixValue(kind, value)
    return { value, key: mixValueKey(change.target, change.param) }
  } catch (error) {
    if (error instanceof MixingInputError) return null
    throw error
  }
}

/**
 * Writes a restore's or a Back to's values as one change group, through the
 * safety rules for the writer's source, so one undo puts it all back. Setup
 * is held unless `withSetup`, and counted. When the console stops answering
 * midway, what was written stays in the group with `failed` set, and the
 * result is `partial`, as it is when some nodes were never read.
 */
export async function writeDiff(input: WriteDiffInput): Promise<RestoreResult> {
  const planned: MixDiffEntry[] = []
  const changes: MixValue[] = []
  const keys: string[] = []
  const held: SceneSetup[] = []
  for (const entry of input.entries) {
    const write = writable(input.kind, entry)
    if (!write) continue
    if (entry.setup && !input.withSetup) {
      held.push(entry.setup)
      continue
    }
    planned.push(entry)
    changes.push(write.value)
    keys.push(write.key)
  }
  const unread = input.unread ?? []
  const none: Omit<RestoreResult, 'planned'> = {
    groupId: null,
    applied: 0,
    skipped: 0,
    failed: null,
    partial: unread.length > 0,
    unread,
    held: countHeld(held),
  }
  if (input.dryRun || changes.length === 0) return { planned, ...none }
  const result = await applyTracked({
    changes,
    source: input.writer.source,
    reason: input.reason,
    userId: input.writer.userId,
  })
  const failedKey =
    result.failed &&
    mixValueKey(result.failed.change.target, result.failed.change.param)
  return {
    ...none,
    planned,
    // Nothing logged (every change left its value as it was): nothing to undo.
    groupId:
      result.applied.length + result.skipped.length > 0 ? result.groupId : null,
    applied: result.applied.length,
    skipped: result.skipped.length,
    // The failed change comes back by its one name, so it is found by key.
    failed: result.failed && {
      address: planned[keys.indexOf(failedKey as string)]?.address ?? '',
      error: result.failed.error,
    },
    partial: result.failed !== null || unread.length > 0,
  }
}
