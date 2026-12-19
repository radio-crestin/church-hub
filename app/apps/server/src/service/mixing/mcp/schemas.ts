import { z } from 'zod'

/** A target as agents write it: its key. */
export const targetKeyInput = z
  .string()
  .describe(
    'The target: `channel:3`, `auxin:1`, `fxreturn:2`, `bus:1`, `fxsend:1`, `matrix:1`, `dca:1`, `main`, `send:3:1` (channel 3 into bus 1), `fx:1`, `headamp:3`, or `console`: the console itself, whose param is any raw OSC address, so every console-wide setting is reachable (`/-prefs/rta/decay`, `/config/solo/source`, `/routing/usb/01/src`).',
  )

/** One value for a target's parameter. */
export const mixValueInput = z.object({
  target: targetKeyInput,
  param: z
    .string()
    .describe(
      "`level` (dB), `on` (false is muted), `name`, `color`, or the path under the target as the console names it: `mix/pan`, `preamp/hpf`, `gate/thr`, `dyn/ratio`, `eq/2/g`; for the `console` target a raw OSC address, e.g. `/-prefs/rta/decay` (osc_list_parameters lists them). The console's setup (routing, +48V, `/config`, `/-prefs`) needs mixing.setup.",
    ),
  value: z
    .union([z.boolean(), z.number(), z.string()])
    .describe('The value: dB for levels, true/false for switches.'),
})

export type MixValueInput = z.infer<typeof mixValueInput>
