import { z } from 'zod'

import { MixingPermissionError } from '../../console/mixingErrors'
import { publicHearingSettings } from '../../hearing/publicHearingSettings'
import { readHearingSettings } from '../../hearing/readHearingSettings'
import { upsertHearingSettings } from '../../hearing/upsertHearingSettings'
import { defineTool } from '../../mcp/defineTool'
import { refuseCopiedSignIn } from '../../mcp/refuseCopiedSignIn'

export const appHearingSettingsTool = defineTool({
  name: 'app_hearing_settings',
  description:
    'The hearing setting (Settings › Mixing › Listening and analysis): whether audio_hear may send clips off this computer to be heard (allowed; on unless a person turned it off), ' +
    "and who hears them: codex, with the ChatGPT account signed in to this computer's Codex and no key (the default; app_hearing_codex says whether it can), or a service with a key: gemini and openai use Settings › Live translation's, openrouter its own key and address. " +
    'Omit everything to read it (canAllow: whether this caller may turn it on; keys: which keys are set, never a key). ' +
    'Only an administrator can turn it on or change where audio goes; an agent may turn it off.',
  input: z.object({
    allowed: z.boolean().optional(),
    provider: z.enum(['codex', 'gemini', 'openrouter', 'openai']).optional(),
    model: z
      .string()
      .max(200)
      .optional()
      .describe("The provider's model; '' for its default"),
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
      (key) => key === 'allowed' && change[key] === false,
    )
    if (!onlyTurnsOff) refuseCopiedSignIn(caller, 'change who hears the clips')
    if (!onlyTurnsOff && !canAllow) {
      throw new MixingPermissionError(
        'Only an administrator can turn hearing on or choose where clips go: ask them to, in Settings › Mixing › Listening and analysis.',
      )
    }
    return { ...publicHearingSettings(upsertHearingSettings(change)), canAllow }
  },
})
