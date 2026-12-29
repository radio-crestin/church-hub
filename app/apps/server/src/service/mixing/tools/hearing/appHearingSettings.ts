import { z } from 'zod'

import { MixingPermissionError } from '../../console/mixingErrors'
import { publicHearingSettings } from '../../hearing/publicHearingSettings'
import { readHearingSettings } from '../../hearing/readHearingSettings'
import { upsertHearingSettings } from '../../hearing/upsertHearingSettings'
import { defineTool } from '../../mcp/defineTool'

export const appHearingSettingsTool = defineTool({
  name: 'app_hearing_settings',
  description:
    'The hearing setting (Settings › Mixing › Listening and analysis): whether audio_hear may send clips off this computer to be heard (allowed; off until a person turns it on), ' +
    "to which provider and model (gemini and openai use Settings › Live translation's keys; openrouter its own key and address), and whether Codex chats run on GPT-6.3 Astra and hear clips themselves (codex). " +
    'Omit everything to read it (canAllow: whether this caller may turn it on; keys: which keys are set, never a key). ' +
    'Only an administrator can turn it on or change where audio goes; an agent may turn it off.',
  input: z.object({
    allowed: z.boolean().optional(),
    provider: z.enum(['gemini', 'openrouter', 'openai']).optional(),
    model: z
      .string()
      .max(200)
      .optional()
      .describe("The provider's model; '' for its default"),
    codex: z.boolean().optional(),
    openrouterApiKey: z
      .string()
      .max(500)
      .optional()
      .describe(
        "OpenRouter's key, kept sealed on this computer; '' removes it",
      ),
    openrouterBaseUrl: z
      .string()
      .url()
      .max(500)
      .optional()
      .describe('An OpenAI-compatible address in place of OpenRouter’s'),
  }),
  permission: 'mixing.setup',
  run: (change, caller) => {
    // Turning it on, or choosing where clips go, sends the church's audio off this computer: an administrator's call.
    const canAllow = caller.kind === 'user' && caller.admin
    const changes = Object.keys(change).filter(
      (key) => change[key as keyof typeof change] !== undefined,
    )
    if (changes.length === 0) {
      return { ...publicHearingSettings(readHearingSettings()), canAllow }
    }
    const onlyTurnsOff = changes.every(
      (key) => (key === 'allowed' || key === 'codex') && change[key] === false,
    )
    if (!onlyTurnsOff && !canAllow) {
      throw new MixingPermissionError(
        'Only an administrator can turn hearing on or choose where clips go: ask them to, in Settings › Mixing › Listening and analysis.',
      )
    }
    return { ...publicHearingSettings(upsertHearingSettings(change)), canAllow }
  },
})
