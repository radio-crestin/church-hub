import { listConsoleSetups } from './listConsoleSetups'
import { upsertConsoleSetup } from './upsertConsoleSetup'

/** A new plan replaces the room's plans still waiting to be applied: they are superseded. */
export function supersedeOpenSetups(roomId: string): void {
  for (const setup of listConsoleSetups(roomId)) {
    if (setup.status === 'proposed' || setup.status === 'awaiting-approval')
      upsertConsoleSetup({ ...setup, status: 'superseded' })
  }
}
