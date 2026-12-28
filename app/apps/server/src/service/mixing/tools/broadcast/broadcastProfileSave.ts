import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { mixerArg } from './mixerArg'
import { profileShape } from './schemas'
import { writeResult } from './writeResult'
import { applyBroadcastNow } from '../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../broadcast/changes/broadcastTarget'
import { inBroadcastTurn } from '../../broadcast/changes/inBroadcastTurn'
import type { BroadcastValue } from '../../broadcast/changes/types'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import type { Rules } from '../../broadcast/types'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

/** The rules without the ones naming a removed profile. */
function rulesWithout(rules: Rules, name: string): Rules {
  const keep = <T extends Record<string, string | undefined>>(map: T) =>
    Object.fromEntries(Object.entries(map).filter(([, p]) => p !== name))
  return {
    scenes: keep(rules.scenes) as Rules['scenes'],
    modes: keep(rules.modes),
  }
}

export const broadcastProfileSaveTool = defineTool({
  name: 'broadcast_profile_save',
  description:
    'Creates or replaces a broadcast mix profile (the channels it turns on or off, the insert values it lays over the ' +
    'setup; never a delay), or removes one (`remove`), with the rules that named it.',
  input: z.object({
    mixer: mixerArg,
    profile: profileShape,
    remove: z.boolean().optional(),
  }),
  permission: 'mixing.control',
  run: ({ mixer, profile, remove }, caller) =>
    inBroadcastTurn(async () => {
      const mixerId = virtualMixerId(mixer)
      const { config } = readBroadcast(mixerId)
      const others = config.profiles.filter((p) => p.name !== profile.name)
      if (remove && others.length === config.profiles.length) {
        throw new MixingInputError(`No profile "${profile.name}"`)
      }
      const profiles = remove ? others : [...others, profile]
      const target = broadcastTarget(mixerId)
      const changes: BroadcastValue[] = [
        { target, param: 'profiles', value: JSON.stringify(profiles) },
      ]
      if (remove) {
        changes.push({
          target,
          param: 'rules',
          value: JSON.stringify(rulesWithout(config.rules, profile.name)),
        })
      }
      const reason = `${remove ? 'Removed' : 'Saved'} profile ${profile.name}`
      const result = await applyBroadcastNow({
        ...broadcastWriter(caller, reason),
        changes,
      })
      const now = readBroadcast(mixerId).config
      return {
        ...writeResult(result),
        profiles: now.profiles,
        rules: now.rules,
      }
    }),
})
