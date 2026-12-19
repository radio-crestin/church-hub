import type { ChainLog, HostFxWrite } from './types'
import { getUserById } from '../../../users/users'
import { upsertChange } from '../../changes/log/upsertChange'
import type { MixChange } from '../../changes/types'
import { VIRTUAL_MIXER_ID } from '../../mixers/types'
import { emitMixingEvent } from '../../mixingEvents'

/**
 * Logs Host FX writes in the change log, as applyTracked logs the console's,
 * on the virtual mixer: each with the value it replaced, so Changes shows it
 * and an undo writes it back. `undoOf`: the change each one undoes.
 */
export function logHostFxWrites(
  writes: HostFxWrite[],
  { writer, groupId }: ChainLog,
  undoOf: (number | null)[] = [],
): MixChange[] {
  const user =
    writer.userId == null
      ? null
      : { id: writer.userId, name: getUserById(writer.userId)?.name ?? null }
  const logged = writes.flatMap((write, i) =>
    JSON.stringify(write.before) === JSON.stringify(write.after)
      ? []
      : [
          upsertChange({
            groupId,
            source: writer.source,
            reason: writer.reason,
            change: write.change,
            before: write.before,
            after: write.after,
            status: 'applied',
            skipReason: null,
            undoOf: undoOf[i] ?? null,
            user,
            agent: writer.agent ?? null,
            sessionId: writer.sessionId ?? null,
            mixer: { kind: 'virtual', id: VIRTUAL_MIXER_ID },
          }),
        ],
  )
  if (logged.length > 0) emitMixingEvent({ type: 'changes' })
  return logged
}
