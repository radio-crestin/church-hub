import { z } from 'zod'

import { slotArg } from './slotArg'
import {
  SNAPSHOT_SCOPE_LENGTH,
  setConsoleSnapshotScope,
} from '../../console-snapshots/snapshotScope'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'

export const consoleSnapshotScopeTool = defineTool({
  name: 'console_snapshot_scope',
  description: `Sets what loading one of the X Air's own snapshots recalls (X AIR Edit's recall scope, its "safes"): ${SNAPSHOT_SCOPE_LENGTH} characters, each + (recalled) or - (kept safe), in this order: channels 1-16, aux, FX returns 1-4, buses 1-6, FX sends 1-4, main LR, DCAs 1-4, FX slots 1-4, then source, input, config, EQ, dynamics, sends to buses 1-6, sends to FX 1-4, fader and pan, mute, In/Out, global config. Read the current one with console_snapshots_list. Logged, so Undo puts it back.`,
  input: z.object({
    slot: slotArg,
    scope: z
      .string()
      .regex(new RegExp(`^[+-]{${SNAPSHOT_SCOPE_LENGTH}}$`))
      .describe(`${SNAPSHOT_SCOPE_LENGTH} characters, each + or -`),
  }),
  permission: 'mixing.control',
  run: ({ slot, scope }, caller) =>
    setConsoleSnapshotScope(slot, scope, writerOf(caller, null)),
})
