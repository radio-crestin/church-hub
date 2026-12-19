import { z } from 'zod'

import { describeSlots } from '../../hostfx/chain/describeSlots'
import { defineTool } from '../../mcp/defineTool'

export const hostFxSlotsTool = defineTool({
  name: 'host_fx_slots',
  description:
    "The chosen console's Host FX slots and the chain of effects in each (up to 8, in signal order): each effect's id in the " +
    'chain, which effect, its parameters (built-in: by id, a choice by name), bypass, and, while the engine runs, its meters ' +
    '(gain reduction, dB), CPU (percent of each buffer) and latency; per slot whether it runs and why not. An effect running ' +
    'an installed plug-in has its vendor and format and `plugin`: state (loading, running, crashed, failed, with a message), ' +
    'paramCount (host_fx_params lists them), and the real-time check: its own CPU, late blocks (it missed the deadline: that ' +
    'block played dry or silent), allocations on the audio thread (null: not counted) and the test run at load (`probe`). And ' +
    "the engine's state and device. Reading never starts the engine. Which bus or channel feeds a slot: host_fx_routing_status.",
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => describeSlots(),
})
