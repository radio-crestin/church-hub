import type {
  CLOUD_BACKUP,
  DRIVE_BACKUP,
} from '../automations/providers/backupKeys'
import { recordRun } from '../automations/runs/recordRun'

/** Notes in Automations how an automatic backup went. */
export const noteBackup = (
  key: typeof DRIVE_BACKUP | typeof CLOUD_BACKUP,
  error: string | null,
) =>
  recordRun({
    type: 'background',
    automations: [key],
    cause: { kind: 'time' },
    result: error === null ? { kind: 'done' } : { kind: 'failed', error },
  })
