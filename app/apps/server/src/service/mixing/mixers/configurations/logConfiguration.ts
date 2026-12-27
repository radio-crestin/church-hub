import { randomUUID } from 'node:crypto'

import { readConfigurationRow } from './configurationRow'
import { configurationParam } from '../changes/configurationParam'
import { logMixerChanges } from '../changes/logMixerChanges'
import { savedReason } from '../changes/mixerReasons'
import { mixerTarget } from '../changes/mixerTarget'
import type { MixerWriter } from '../changes/types'
import type { MixerTag } from '../types'

/**
 * Logs what was done to configuration `id` of a mixer, so Undo puts it back whole: `before` is what
 * readConfigurationRow gave before it ('': it is new).
 */
export function logConfiguration(
  mixer: MixerTag,
  id: number,
  {
    what,
    name,
    before,
  }: {
    what: 'saved' | 'renamed' | 'deleted'
    name: string
    before: string
  },
  writer: MixerWriter,
): void {
  logMixerChanges(
    {
      ...writer,
      reason: writer.reason ?? savedReason(what, name),
      groupId: randomUUID(),
    },
    [
      {
        target: mixerTarget(mixer),
        param: configurationParam(id),
        before,
        after: readConfigurationRow(mixer, id),
      },
    ],
  )
}
