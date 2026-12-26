import { getRawDatabase } from '../../db'

/** Whether anything edited here still waits to be sent. */
export function hasPendingChanges(): boolean {
  return (
    getRawDatabase().query('SELECT 1 FROM sync_pending LIMIT 1').get() !== null
  )
}
