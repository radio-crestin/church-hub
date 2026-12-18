import { listConsoleSetups } from './listConsoleSetups'
import { upsertConsoleSetup } from './upsertConsoleSetup'

/** A new plan replaces the room's plans still waiting to be applied: they are superseded. */
export function supersedeOpenSetups(roomId: string): void {
  const open = listConsoleSetups(roomId, {
    statuses: ['proposed', 'awaiting-approval'],
  })
  for (const setup of open)
    upsertConsoleSetup({ ...setup, status: 'superseded' })
}
