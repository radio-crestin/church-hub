import { z } from 'zod'

import { runConsoleSlots } from '../../hostfx/chain/runConsoleSlots'
import { configureEngine } from '../../hostfx/engine/configureEngine'
import { readHostFxSettings } from '../../hostfx/settings/readHostFxSettings'
import { requireAdmin } from '../../hostfx/settings/requireAdmin'
import { upsertHostFxSettings } from '../../hostfx/settings/upsertHostFxSettings'
import { defineTool } from '../../mcp/defineTool'
import { requirePermission } from '../../mcp/requirePermission'
import { getActiveConsole } from '../getActiveConsole'

export const hostFxSettingsTool = defineTool({
  name: 'host_fx_settings',
  description:
    "Host FX's settings on this computer. interface: the sound card the engine plays through (deviceId from " +
    "osc_list_audio_devices; '' = automatic, the console's USB interface), its sampleRate and bufferFrames (null: the " +
    "device's rate, 64 samples); mixing.setup changes it and a running engine moves at once. pluginsAllowed: whether the " +
    "user's installed VST3/CLAP plug-ins may be scanned and run in Host FX chains at all; they are other companies' code, " +
    'so it is off until an administrator turns it on; mixing.setup turns it off, and the running chains drop them at once (the rest ' +
    'of each chain runs; host_fx_slots lists them in pluginsOff). Omit both to read them (canAllow: whether ' +
    'this caller may turn plug-ins on).',
  input: z.object({
    pluginsAllowed: z
      .boolean()
      .optional()
      .describe('Allow installed plug-ins; omitted: unchanged'),
    interface: z
      .object({
        deviceId: z
          .string()
          .describe(
            "An audio device's id; '' = automatic (the console's USB interface)",
          ),
        sampleRate: z.number().int().min(8000).max(384000).nullable(),
        bufferFrames: z.number().int().min(16).max(1024).nullable(),
      })
      .optional()
      .describe('The sound card Host FX plays through; omitted: unchanged'),
  }),
  permission: 'mixing.view',
  run: async ({ pluginsAllowed, interface: chosen }, caller) => {
    const canAllow =
      caller.kind === 'user' && caller.admin && !caller.openSignIn
    if (pluginsAllowed === true)
      requireAdmin(caller, 'allow installed plug-ins')
    if (pluginsAllowed === false)
      requirePermission(caller, 'mixing.setup', 'Turning plug-ins off')
    if (chosen)
      requirePermission(caller, 'mixing.setup', 'Choosing the audio interface')
    if (pluginsAllowed === undefined && !chosen)
      return { ...readHostFxSettings(), canAllow }
    const before = readHostFxSettings()
    const saved = upsertHostFxSettings({
      ...(pluginsAllowed !== undefined && { pluginsAllowed }),
      ...(chosen && { interface: chosen }),
    })
    const consoleId = getActiveConsole().console?.id
    // The running chains take their plug-ins out, or back in.
    if (consoleId && saved.pluginsAllowed !== before.pluginsAllowed)
      await runConsoleSlots(consoleId)
    else if (chosen) await configureEngine()
    return { ...saved, canAllow }
  },
})
