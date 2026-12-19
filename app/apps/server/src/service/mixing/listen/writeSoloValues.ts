import type { Listener } from './types'
import { applyTracked } from '../changes/applyTracked'
import type { TrackedResult } from '../changes/types'

/**
 * Writes solo switches and solo settings by OSC address as one change-log
 * group (applyTracked), so a listen and a clear solo are logged and undoable
 * like any change: as a person's (the phones, never the room's sound, so no
 * agent pace or lock holds it back, and nothing is locked from automation),
 * the solo loop already checked by the caller (checkListenSafe).
 */
export function writeSoloValues(
  values: { address: string; value: string | number }[],
  by: Listener,
  reason: string,
  groupId?: string,
): Promise<TrackedResult> {
  return applyTracked({
    changes: values.map(({ address, value }) => ({
      target: { kind: 'console' },
      param: address,
      value,
    })),
    source: 'operator',
    reason,
    groupId,
    userId: by.userId,
    agent: by.agent,
    lock: false,
    confirmSoloLoop: true,
  })
}
