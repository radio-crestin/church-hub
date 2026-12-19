import { consoleSnapshotSession, pad2 } from './consoleSnapshotSession'
import type { ConsoleSnapshotWrite } from './types'
import { applyTracked } from '../changes/applyTracked'
import { MixingInputError } from '../console/mixingErrors'
import { activeMixer } from '../mixers/activeMixer'
import type { MixWriter } from '../tools/types'

/**
 * How many sections a snapshot's recall scope has, as X AIR Edit sends it:
 * channels 1-16, aux, FX returns 1-4, buses 1-6, FX sends 1-4, main LR,
 * DCAs 1-4, FX slots 1-4, then source, input, config, EQ, dynamics, sends to
 * buses 1-6 and to FX 1-4, fader and pan, mute, In/Out and global config.
 */
export const SNAPSHOT_SCOPE_LENGTH = 59

/**
 * Sets what loading the console's snapshot `slot` recalls: one `+`
 * (recalled) or `-` (kept safe) per section. Logged, so Undo puts it back.
 */
export async function setConsoleSnapshotScope(
  slot: number,
  scope: unknown,
  writer: MixWriter,
): Promise<ConsoleSnapshotWrite & { scope: string }> {
  consoleSnapshotSession(slot)
  if (
    typeof scope !== 'string' ||
    !new RegExp(`^[+-]{${SNAPSHOT_SCOPE_LENGTH}}$`).test(scope)
  ) {
    throw new MixingInputError(
      `\`scope\` is ${SNAPSHOT_SCOPE_LENGTH} characters, each + (recalled) or - (kept safe)`,
    )
  }
  await applyTracked({
    ...writer,
    changes: [
      {
        target: { kind: 'console' },
        param: `/-snap/${pad2(slot)}/scope`,
        value: scope,
      },
    ],
  })
  return { slot, name: '', scope, mixer: activeMixer() }
}
