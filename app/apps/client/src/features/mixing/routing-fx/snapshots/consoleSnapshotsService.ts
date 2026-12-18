import type { ConsoleSnapshotLoad, ConsoleSnapshots } from './types'
import { mixingRequest } from '../../service/mixingRequest'

/** The console's own snapshot slots, read now. */
export function fetchConsoleSnapshots(): Promise<ConsoleSnapshots> {
  return mixingRequest<ConsoleSnapshots>('console-snapshots')
}

/** Loads a slot: a backup first, its changes one change group. */
export function loadConsoleSnapshot(
  slot: number,
): Promise<ConsoleSnapshotLoad> {
  return mixingRequest<ConsoleSnapshotLoad>(
    `console-snapshots/${slot}/load`,
    {},
  )
}

/** Saves the live mix into a slot, replacing it (the person confirmed). */
export function saveConsoleSnapshot(slot: number, name: string) {
  return mixingRequest(`console-snapshots/${slot}/save`, {
    name,
    confirmed: true,
  })
}

export function renameConsoleSnapshot(slot: number, name: string) {
  return mixingRequest(`console-snapshots/${slot}/rename`, { name })
}

/** Empties a slot (the person confirmed). */
export function deleteConsoleSnapshot(slot: number) {
  return mixingRequest(
    `console-snapshots/${slot}`,
    { confirmed: true },
    'DELETE',
  )
}
